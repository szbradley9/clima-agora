# Clima Agora — previsão do tempo

> Previsão com dados abertos da [Open-Meteo](https://open-meteo.com/), sem chave de API e sem cadastro.

![Screenshot do projeto](docs/screenshot.png)

<p align="center">
  <img src="docs/mobile.png" alt="Clima Agora no celular" width="260" />
  <img src="docs/busca.png" alt="Busca com sugestões de cidades" width="480" />
</p>
<p align="center">
  <img src="docs/rio.png" alt="Rio de Janeiro em Fahrenheit com favorito salvo" width="480" />
</p>


## Sobre

Segundo projeto do portfólio. O objetivo é provar consumo de API real, estados de
interface e acessibilidade — sem depender de chave paga ou back-end.

A pessoa busca uma cidade, vê o clima agora, as próximas 24 horas e os próximos
7 dias, salva cidades favoritas e alterna entre °C e °F.

## Funcionalidades

- [x] Busca de cidade com *debounce* e sugestões (padrão combobox: setas, Enter e Escape)
- [x] Geolocalização com fallback para "Minha localização" se o reverso falhar
- [x] Clima atual: temperatura, sensação, umidade, vento e chuva
- [x] Próximas 24 horas em faixa horizontal
- [x] Próximos 7 dias com barra de variação mínima/máxima
- [x] Favoritos no `localStorage` (até 8 cidades)
- [x] Alternância °C / °F persistida
- [x] Tema do cartão muda por condição e por dia/noite
- [x] Estados de carregamento e de erro com "Tentar novamente"
- [x] Responsivo de 320px a 1440px
- [x] Ícones SVG inline (sem biblioteca externa)

## Stack

- HTML5 semântico
- CSS3 (Grid, Flexbox, variáveis, mobile-first)
- JavaScript puro (fetch, AbortController, localStorage)
- [Open-Meteo](https://open-meteo.com/) — geocoding e previsão
- [BigDataCloud](https://www.bigdatacloud.com/) — geocodificação reversa (opcional)

## Como rodar

```bash
git clone https://github.com/szbradley9/clima-agora.git
cd clima-agora
# abra index.html no navegador ou use Live Server
```

## Decisões técnicas

- **Sem chave de API**: Open-Meteo é aberta e liberada para CORS. Isso elimina
  a necessidade de proxy serverless e mantém o projeto 100% estático.
- **`AbortController` na busca**: cada digitação cancela a requisição anterior,
  evitando resposta fora de ordem sobrescrevendo a mais recente.
- **Combobox acessível**: `aria-expanded`, `aria-activedescendant`, navegação por
  teclado e foco visível — não é só um `div` com `onclick`.
- **Persistência local**: unidade, última cidade e favoritos ficam no
  `localStorage`; não há back-end nem coleta de dados.
- **Tema por condição**: o gradiente do cartão principal é definido por código WMO
  + dia/noite, o que dá contexto visual sem imagem pesada.

## Limitações

- Dados são da Open-Meteo; a precisão varia por região.
- Favoritos ficam apenas no navegador (não sincronizam entre dispositivos).
- A geocodificação reversa depende do BigDataCloud; se falhar, o app mostra
  "Minha localização" com as coordenadas.

## Qualidade

Auditoria com Lighthouse (build estático, emulação mobile):

| Categoria       | Nota |
| --------------- | ---- |
| Performance     | 98   |
| Acessibilidade  | 100  |
| Boas práticas   | 100  |
| SEO             | 100  |

- Contraste de texto corrigido para WCAG AA.
- Layout verificado de 320px a 1440px, sem rolagem horizontal.

## Deploy

🔗 [Ver online](https://szbradley9.github.io/clima-agora/)

## Licença

MIT. Dados meteorológicos: Open-Meteo, CC BY 4.0.
