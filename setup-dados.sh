#!/bin/bash
# ============================================================
# SETUP COMPLETO - Farmacia Hospitalar BP
# Roda APOS o docker compose up --build -d
# ============================================================

echo ""
echo "============================================"
echo "  FARMACIA HOSPITALAR - SETUP DE DADOS"
echo "============================================"
echo ""

# Aguardar Postgres ficar pronto
echo "[1/5] Aguardando Postgres ficar pronto..."
for i in $(seq 1 30); do
    docker exec farmacia_postgres pg_isready -U farmacia -d farmacia > /dev/null 2>&1 && break
    echo "  Tentativa $i/30..."
    sleep 2
done

docker exec farmacia_postgres pg_isready -U farmacia -d farmacia > /dev/null 2>&1
if [ $? -ne 0 ]; then
    echo "ERRO: Postgres nao ficou pronto em 60 segundos."
    exit 1
fi
echo "  Postgres OK!"

# Preparar tabela
echo ""
echo "[2/5] Preparando tabela uso_antibiotico..."
docker exec farmacia_postgres psql -U farmacia -d farmacia -c "ALTER TABLE uso_antibiotico DROP CONSTRAINT IF EXISTS chk_datas;"
docker exec farmacia_postgres psql -U farmacia -d farmacia -c "ALTER TABLE uso_antibiotico ALTER COLUMN data_termino DROP NOT NULL;"
docker exec farmacia_postgres psql -U farmacia -d farmacia -c "DELETE FROM uso_antibiotico;"
echo "  Tabela preparada!"

# Importar dados da planilha
echo ""
echo "[3/5] Importando 21.957 registros de uso de antibioticos..."
docker cp import_data.csv farmacia_postgres:/tmp/import_data.csv
docker exec farmacia_postgres psql -U farmacia -d farmacia -c "\COPY uso_antibiotico (data_registro, farmaceutico, atendimento, paciente, antibiotico_nome, frequencia_dia, data_inicio, data_termino, convenio, diagnostico, enfermaria, leito, periodo_dias, quantidade_utilizada, valor_unitario, valor_total, status, criado_por) FROM '/tmp/import_data.csv' WITH (FORMAT csv, DELIMITER E'\t', NULL '\\N');"

# Restaurar constraint
docker exec farmacia_postgres psql -U farmacia -d farmacia -c "ALTER TABLE uso_antibiotico ADD CONSTRAINT chk_datas CHECK (data_termino IS NULL OR data_termino >= data_inicio) NOT VALID;"

# Cadastrar todos os 45 antibioticos
echo ""
echo "[4/5] Cadastrando 45 antibioticos com valores unitarios..."
docker exec farmacia_postgres psql -U farmacia -d farmacia -c "
INSERT INTO antibioticos (nome, apresentacao, unidade_medida, valor_unitario, ativo, criado_por)
SELECT n, a, u, v, true, 'SISTEMA'
FROM (VALUES
  ('Anfotericina B 50 mg','Ampola','ampola',37.94),
  ('Aciclovir 250 mg','Ampola','ampola',6.2),
  ('Ampicilina 1g FA','Ampola','ampola',3.95),
  ('Benzetacil 1.200.000UI FA','Ampola','ampola',6.32),
  ('Benzetacil 500.000UI FA','Ampola','ampola',9.5),
  ('Cefalotina 1G','Ampola','ampola',3.5),
  ('Cefazolina 1 G','Ampola','ampola',4.15),
  ('Cefepima 1G','Ampola','ampola',7.25),
  ('Cefepima 2G','Ampola','ampola',14.5),
  ('Ceftazidima 1G','Ampola','ampola',16.75),
  ('Ceftriaxona 1G','Ampola','ampola',3.35),
  ('Ceftriaxona 2G','Ampola','ampola',6.7),
  ('Cefuroxima 750 mg','Ampola','ampola',8.5),
  ('Ciprofloxacina 200 mg','Bolsa','bolsa',7.83),
  ('Ciprofloxacina 400 mg','Bolsa','bolsa',15.66),
  ('Claritromicina 500 mg','Ampola','ampola',17.0),
  ('Daptomicina 500 mg','Ampola','ampola',276.0),
  ('Fluconazol 200 mg','Bolsa','bolsa',7.0),
  ('Fluconazol 400 mg','Bolsa','bolsa',14.0),
  ('Fosfato de Clindamicina 600 mg/4ml','Ampola','ampola',3.3),
  ('Gentamicina 80 mg','Ampola','ampola',1.1),
  ('Imipenem 500 mg','Ampola','ampola',37.59),
  ('Levofloxacina 500 mg','Ampola','ampola',12.99),
  ('Linezolida 600 mg','Bolsa','bolsa',19.0),
  ('Meropenem 1G','Frasco','frasco',14.8),
  ('Meropenem 2G','Frasco','frasco',29.6),
  ('Meropenem 500 mg','Frasco','frasco',7.4),
  ('Metronidazol 5 mg/ml','Bolsa','bolsa',4.0),
  ('Micafungina 100 g','Frasco','frasco',370.0),
  ('Micafungina 50 g','Frasco','frasco',185.0),
  ('Oxacilina 2 g','Frasco','frasco',15.2),
  ('Oxacilina 500 mg','Frasco','frasco',3.8),
  ('Piperacilina-tazobactam 4,5G','Frasco','frasco',15.0),
  ('Sulfametoxazol+Trimetropina','Ampola','ampola',3.52),
  ('Sulfato de Amicacina 1 g','Ampola','ampola',6.1),
  ('Sulfato de Amicacina 100 mg','Ampola','ampola',1.34),
  ('Sulfato de Amicacina 500 mg','Ampola','ampola',3.05),
  ('Sulfato de Polimixina B 1.000.000 UI','Frasco','frasco',25.0),
  ('Sulfato de Polimixina B 1.500.000 UI','Frasco','frasco',37.5),
  ('Sulfato de Polimixina B 500.000 UI','Frasco','frasco',12.5),
  ('Teicoplanina 400 mg','Frasco','frasco',38.0),
  ('Tigeciclina 50 mg','Frasco','frasco',67.0),
  ('Vancomicina 1 g','Frasco','frasco',9.04),
  ('Vancomicina 500 mg','Frasco','frasco',4.7),
  ('Zerbaxa 1g/500mg','Frasco','frasco',384.18)
) AS t(n,a,u,v)
WHERE NOT EXISTS (SELECT 1 FROM antibioticos WHERE LOWER(nome) = LOWER(t.n));
"

# Verificar
echo ""
echo "[5/5] Verificando importacao..."
echo ""
docker exec farmacia_postgres psql -U farmacia -d farmacia -c "SELECT COUNT(*) as registros_uso FROM uso_antibiotico;"
docker exec farmacia_postgres psql -U farmacia -d farmacia -c "SELECT COUNT(*) as antibioticos_cadastrados FROM antibioticos;"
docker exec farmacia_postgres psql -U farmacia -d farmacia -c "SELECT convenio, COUNT(*) as qtd FROM uso_antibiotico GROUP BY convenio ORDER BY qtd DESC LIMIT 10;"

echo ""
echo "============================================"
echo "  SETUP CONCLUIDO COM SUCESSO!"
echo "  Acesse: http://localhost"
echo "============================================"
echo ""
