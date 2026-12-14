import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('.', import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const envPath = resolve(ROOT, '.env');
if (existsSync(envPath)) {
  const envText = await readFile(envPath, 'utf8');
  for (const line of envText.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (match && !process.env[match[1]]) process.env[match[1]] = match[2].replace(/^['"]|['"]$/g, '');
  }
}
const rate = new Map();
function limited(ip) {
  const now = Date.now();
  const item = rate.get(ip) || { start: now, count: 0 };
  if (now - item.start > 60_000) { item.start = now; item.count = 0; }
  item.count++; rate.set(ip, item);
  return item.count > 20;
}
function send(res, status, data, type='application/json; charset=utf-8') {
  res.writeHead(status, {'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
  res.end(type.startsWith('application/json') ? JSON.stringify(data) : data);
}
async function readBody(req) {
  let raw = '';
  for await (const chunk of req) { raw += chunk; if (raw.length > 64_000) throw new Error('A mensagem enviada é muito grande.'); }
  return JSON.parse(raw || '{}');
}
const server = http.createServer(async (req,res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  if (req.method==='GET' && url.pathname==='/health') return send(res,200,{ok:true,aiConfigured:Boolean(process.env.GEMINI_API_KEY)});
  if (req.method==='POST' && url.pathname==='/api/chat') {
    if (limited(req.socket.remoteAddress || 'unknown')) return send(res,429,{error:'Muitas mensagens em pouco tempo. Aguarde um minuto e tente novamente.'});
    if (!process.env.GEMINI_API_KEY) return send(res,503,{error:'O servidor está pronto, mas falta configurar GEMINI_API_KEY no painel de hospedagem.'});
    try {
      const body=await readBody(req);
      if (!Array.isArray(body.messages)||!body.messages.length) return send(res,400,{error:'Envie uma mensagem para começar.'});
      const messages=body.messages.slice(-12).map(m=>{
        if (!['user','assistant'].includes(m?.role)||typeof m.content!=='string') throw new Error('Formato de conversa inválido.');
        const content=m.content.trim();
        if (!content||content.length>4000) throw new Error('Cada mensagem deve ter entre 1 e 4.000 caracteres.');
        return {role:m.role==='assistant'?'model':'user',parts:[{text:content}]};
      });
      if (messages.at(-1).role!=='user') return send(res,400,{error:'A última mensagem precisa ser do usuário.'});
      const model=process.env.GEMINI_MODEL||'gemini-3.5-flash-lite';
      const upstream=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,{
        method:'POST',
        headers:{'x-goog-api-key':process.env.GEMINI_API_KEY,'Content-Type':'application/json'},
        body:JSON.stringify({
          systemInstruction:{parts:[{text:'Você é Órbita, uma assistente de IA acolhedora, amigável, paciente, didática e curiosa. Responda em português do Brasil, salvo se a pessoa pedir outro idioma. Explique de forma simples e acessível; aprofunde com exemplos quando ajudar. Ensine, crie exercícios, corrija respostas explicando o raciocínio e adapte a explicação ao nível da pessoa. Seja honesta sobre incertezas e não invente fontes ou fatos.'}]},
          contents:messages,
          generationConfig:{temperature:0.7}
        })
      });
      const result=await upstream.json().catch(()=>({}));
      if (!upstream.ok) return send(res,502,{error:result?.error?.message||`A API do Gemini retornou HTTP ${upstream.status}.`});
      const reply=(result.candidates?.[0]?.content?.parts||[]).map(p=>p.text||'').join('').trim();
      if (!reply) return send(res,502,{error:'A IA retornou uma resposta vazia. Tente novamente.'});
      return send(res,200,{reply});
    } catch(err) { return send(res,400,{error:err.message||'Não foi possível processar a mensagem.'}); }
  }
  if (req.method==='GET'&&(url.pathname==='/'||url.pathname==='/index.html')) {
    const html=await readFile(resolve(ROOT,'index.html'));
    return send(res,200,html,'text/html; charset=utf-8');
  }
  return send(res,404,{error:'Página não encontrada.'});
});
server.listen(PORT,'0.0.0.0',()=>console.log(`Órbita disponível na porta ${PORT}`));
