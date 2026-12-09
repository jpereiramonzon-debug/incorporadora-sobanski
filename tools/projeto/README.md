# Pavimento tipo a partir do PDF

Gera `assets/projeto-tipo.json`, que alimenta `projeto.html`, a partir da prancha 1 do
projeto arquitetônico (`PROJETO ARQUITETÔNICO 16.03.pdf`).

1. Renderize a planta do pavimento tipo a 300 dpi:
   `page.get_pixmap(dpi=300, clip=Rect(640,1120,1760,1544))`.
   Exporte junto as palavras (`get_text('words')`) e as cotas: os pontos azuis das linhas de cota
   viram `dims.json`.
2. `walls2.py` usa as cotas (faixas de 15 cm) para achar cada parede no desenho.
3. `gen.py` monta as peças da geometria:
   - janelas pelo rótulo `Jxx L×H/peitoril`;
   - vergas de porta a 2,10 m;
   - guarda-corpos de vidro de 1,10 m;
   - pé-direito de 2,80 m.
4. `part.py` faz o resto do pós-processamento:
   - separa os cômodos;
   - agrupa os cômodos por apartamento, conferido com as plantas de cada tipo;
   - calcula o contorno real do piso, com os recuos.
