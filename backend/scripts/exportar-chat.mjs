import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';

const transcriptPath = 'C:/Users/elalo/.gemini/antigravity/brain/17e4c9a0-6039-4816-bb42-5ea51e739011/.system_generated/logs/transcript.jsonl';
const outputPath = path.resolve('docs/historial-conversacion.md');

async function main() {
  if (!fs.existsSync(transcriptPath)) {
    console.error('No se encontró el archivo de transcript.');
    process.exit(1);
  }

  const fileStream = fs.createReadStream(transcriptPath, { encoding: 'utf-8' });
  const rl = readline.createInterface({ input: fileStream, crlfDelay: Infinity });

  let md = '# Bitácora Completa de la Conversación\n\n';
  md += '**Proyecto:** Apoyo Tutorial IT Tlalnepantla (Residencias Profesionales)\n';
  md += `**Conversación ID:** \`17e4c9a0-6039-4816-bb42-5ea51e739011\`\n`;
  md += `**Fecha de exportación:** ${new Date().toLocaleString('es-MX')}\n\n`;
  md += '---\n\n';

  let turno = 1;

  for await (const line of rl) {
    if (!line.trim()) continue;
    try {
      const obj = JSON.parse(line);
      if (obj.type === 'USER_INPUT' && obj.content) {
        let content = obj.content;
        const match = content.match(/<USER_REQUEST>([\s\S]*?)<\/USER_REQUEST>/);
        if (match) {
          content = match[1].trim();
        } else {
          content = content.replace(/<[^>]+>[\s\S]*?<\/[^>]+>/g, '').trim();
        }
        if (content) {
          md += `## 👤 Usuario (Turno ${turno})\n\n`;
          md += `${content}\n\n`;
        }
      } else if (obj.source === 'MODEL' && obj.type === 'PLANNER_RESPONSE' && obj.content) {
        const content = obj.content.trim();
        if (content) {
          md += `## 🤖 Asistente Antigravity\n\n`;
          md += `${content}\n\n`;
          md += '---\n\n';
          turno++;
        }
      }
    } catch {}
  }

  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, md, 'utf-8');
  console.log(`Conversación exportada exitosamente a: ${outputPath}`);
}

main().catch(console.error);

