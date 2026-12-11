# Gerador de vídeo de aniversário ILUMI

Página única (`index.html`) que gera o vídeo de aniversário ILUMI direto no navegador: envie a foto, digite o nome,
ajuste o enquadramento do rosto e o tamanho/posição do nome, e baixe o MP4 1080×1920 (23 s, 30 fps) com a animação 3D,
a trilha e a capa (tela da foto como 1º quadro e capa embutida). Nada é enviado para servidor.

Funciona no Google Chrome e no Microsoft Edge atualizados (usa WebCodecs para gerar H.264 + AAC).

## Reconstruir o index.html

```bash
cd fonte
npm i three@0.169.0 mp4-muxer@5 esbuild
node build.mjs            # gera dist/index.html; copie para a raiz
```

- `fonte/engine.js`: cena 3D, animações e linha do tempo (template final aprovado; não mudar)
- `fonte/app.js`: interface, prévia e geração do MP4
- `fonte/page.html`: layout da página
- `fonte/assets/`: fontes Inter Display (subconjunto latino), logo, trilha
