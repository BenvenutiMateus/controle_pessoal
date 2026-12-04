import { withSupabase } from "npm:@supabase/server@1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const expenseCategories = [
  "Moradia", "Alimentação", "Transporte", "Saúde", "Educação", "Lazer",
  "Assinaturas", "Impostos", "Mercado", "Farmácia", "Outros",
];
const incomeCategories = [
  "Salário", "Freelance", "Investimentos", "Vendas", "Reembolso", "Outros",
];
const paymentMethods = ["Pix", "Cartão de Crédito", "Boleto", "Dinheiro", "Transferência"];
const frequencies = ["Único", "Semanal", "Mensal", "Anual"];
const statuses = ["Pendente", "Pago", "Agendado", "Cancelado"];

const responseSchema = {
  type: "OBJECT",
  properties: {
    kind: { type: "STRING", enum: ["expense", "income"] },
    date: { type: "STRING", description: "Data no formato YYYY-MM-DD." },
    description: { type: "STRING" },
    amount: { type: "NUMBER", description: "Valor positivo em reais." },
    category: { type: "STRING" },
    payment_method: { type: "STRING", enum: paymentMethods },
    status: { type: "STRING", enum: statuses },
    paid_amount: { type: "NUMBER", description: "Valor pago; use 0 quando não informado." },
    frequency: { type: "STRING", enum: frequencies },
    notes: { type: "STRING" },
  },
  required: [
    "kind", "date", "description", "amount", "category", "payment_method",
    "status", "paid_amount", "frequency", "notes",
  ],
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function validDate(value: unknown) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function normalizeTransaction(value: Record<string, unknown>, referenceDate: string) {
  const kind = value.kind === "income" ? "income" : value.kind === "expense" ? "expense" : null;
  const amount = Number(value.amount);
  const paidAmount = Number(value.paid_amount);
  const date = validDate(value.date) ? value.date : referenceDate;
  const description = String(value.description || "").trim().slice(0, 120);
  const category = String(value.category || "Outros");
  const paymentMethod = String(value.payment_method || "Pix");
  const status = String(value.status || "Pendente");
  const frequency = String(value.frequency || "Único");

  if (!kind || !description || !Number.isFinite(amount) || amount <= 0 || !validDate(date)) {
    throw new Error("O Gemini não conseguiu identificar um lançamento válido.");
  }
  if (!(kind === "income" ? incomeCategories : expenseCategories).includes(category)) {
    throw new Error("A categoria retornada pelo Gemini é inválida.");
  }
  if (!paymentMethods.includes(paymentMethod) || !statuses.includes(status) || !frequencies.includes(frequency)) {
    throw new Error("O Gemini retornou uma opção inválida para o lançamento.");
  }

  return {
    kind,
    date,
    description,
    amount: Math.round(amount * 100) / 100,
    category,
    payment_method: paymentMethod,
    status: kind === "income" ? "Pago" : status,
    paid_amount: kind === "income" ? 0 : Math.max(0, Math.round((Number.isFinite(paidAmount) ? paidAmount : 0) * 100) / 100),
    frequency,
    notes: String(value.notes || "").trim().slice(0, 1000),
  };
}

const handler = withSupabase({ auth: "user" }, async (request, context) => {
  if (request.method !== "POST") return jsonResponse({ error: "Método não permitido." }, 405);

  const geminiKey = Deno.env.get("GEMINI_API_KEY");
  if (!geminiKey) return jsonResponse({ error: "A função ainda não tem GEMINI_API_KEY configurada." }, 500);

  let body: { text?: unknown; current_date?: unknown };
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: "Corpo da requisição inválido." }, 400);
  }

  const text = typeof body.text === "string" ? body.text.trim() : "";
  const referenceDate = validDate(body.current_date) ? String(body.current_date) : new Date().toISOString().slice(0, 10);
  if (text.length < 3 || text.length > 1000) {
    return jsonResponse({ error: "Descreva o lançamento com entre 3 e 1000 caracteres." }, 400);
  }

  const prompt = `Você é um assistente de controle financeiro. Converta a descrição do usuário em exatamente um lançamento financeiro.

Data de referência: ${referenceDate}. Se o usuário não informar uma data, use essa data. Interprete valores em reais, inclusive vírgula decimal.
Escolha kind=expense para despesa e kind=income para receita.
Categorias de despesa: ${expenseCategories.join(", ")}.
Categorias de receita: ${incomeCategories.join(", ")}.
Métodos: ${paymentMethods.join(", ")}.
Frequências: ${frequencies.join(", ")}.
Para receita, use status=Pago e paid_amount=0. Para despesa sem indicação de pagamento, use status=Pendente e paid_amount=0.
Retorne apenas o JSON exigido pelo esquema, sem explicações.

Descrição do usuário: ${text}`;

  const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": geminiKey,
    },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: "application/json",
        responseSchema,
      },
    }),
  });

  if (!response.ok) {
    console.error("Gemini API error", response.status, await response.text());
    return jsonResponse({ error: "O Gemini não conseguiu interpretar o lançamento agora." }, 502);
  }

  const result = await response.json();
  const generatedText = result?.candidates?.[0]?.content?.parts?.map((part: { text?: string }) => part.text || "").join("");
  if (!generatedText) return jsonResponse({ error: "O Gemini retornou uma resposta vazia." }, 502);

  try {
    return jsonResponse({ transaction: normalizeTransaction(JSON.parse(generatedText), referenceDate) });
  } catch (error) {
    console.error("Invalid Gemini response", error, generatedText);
    return jsonResponse({ error: error instanceof Error ? error.message : "Resposta inválida do Gemini." }, 502);
  }
});

export default {
  fetch: async (request: Request) => {
    if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
    try {
      return await handler(request);
    } catch (error) {
      console.error("parse-transaction error", error);
      return jsonResponse({ error: "Não foi possível interpretar o lançamento." }, 500);
    }
  },
};
