import { createServer } from "node:http";
import { readFile } from "node:fs/promises";

const port = Number(process.env.PORT || 4173);
const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY;

if (!url || !url.startsWith("https://") || !key) {
  console.error("Defina SUPABASE_URL e SUPABASE_PUBLISHABLE_KEY antes de iniciar o servidor.");
  process.exit(1);
}

const source = await readFile(new URL("../index.html", import.meta.url), "utf8");
const html = source
  .replace('"__SUPABASE_URL__"', JSON.stringify(url))
  .replace('"__SUPABASE_PUBLISHABLE_KEY__"', JSON.stringify(key));

const server = createServer((request, response) => {
  if (request.url !== "/" && request.url !== "/index.html") {
    response.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
    response.end("Não encontrado");
    return;
  }

  response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  response.end(html);
});

server.listen(port, "127.0.0.1", () => {
  console.log(`Controle Pessoal disponível em http://127.0.0.1:${port}`);
  console.log("Pressione Ctrl+C para encerrar.");
});
