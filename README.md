# PROJECT AIR GUITAR (sobre o Neural Vision)

## Violão no ar

1. `npm install` e `npm run dev`, abra o endereço e clique em **INICIAR INSTRUMENTO** (liga som e câmera).
2. Fique a um braço ou mais da câmera e passe os dedos pelas cordas, para cima ou para baixo.
3. Teclas 1 a 9 trocam a afinação/acorde. Se tocar notas demais, escolha **Só o indicador**.

Cordas de cima para baixo vão do grave ao agudo. Os sons são sintetizados no navegador (não são gravações de um violão).
Com o instrumento ativo, o rosto é analisado em quadros alternados; desligar **Rastrear rosto** reduz o atraso.

Módulos: `src/audio/` (som), `src/interaction/` (cruzamento das cordas), `src/visual/` (cordas e partículas),
`src/components/InstrumentControls.js` (painel).

Rastreamento de mãos (até 2, 21 pontos cada) e rosto em tempo real no navegador, com MediaPipe Tasks Vision.

## Como rodar

Precisa do Node.js 22.12 ou mais novo, Chrome ou Edge e uma webcam.

```bash
npm install
npm run dev
```

Abra o endereço mostrado (http://localhost:5173) e clique em **Ativar câmera**.

Na primeira execução os dois modelos são baixados de `storage.googleapis.com`, então é preciso internet.
O vídeo é processado no navegador e não é enviado a nenhum servidor pelo código do projeto.

Publicar: `npm run build` gera a pasta `dist/`. Na Vercel, escolha o preset Vite. A câmera exige HTTPS.

## Arquitetura

- `src/main.js`: liga tudo; um laço de análise (só em quadros novos) e um de desenho, ambos com `requestAnimationFrame`
- `src/components/`: câmera, mãos, rosto, gestos, efeitos e painel
- `src/utils/`: filtro One Euro (suavização) e geometria
- `test/`: testes da lógica de gestos (`npm test`)

A análise roda na thread principal (não usa Web Worker), na GPU quando disponível.
Desempenho: acima de 30 ms por análise o rosto passa a ser lido em quadros alternados; acima de 45 ms por 3 s a resolução é reduzida.

## Ajuste fino

- Limiares de gestos: seção "Sensibilidade dos gestos" no painel, ou `DEFAULT_THRESHOLDS`.
- Se "mão direita" e "mão esquerda" aparecerem trocadas, inverta a linha `side` em `HandTracking.js`.
