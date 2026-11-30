import express from "express";
import cors from "cors";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import pg from "pg";
import oracledb from "oracledb";

const { Pool } = pg;

pg.types.setTypeParser(1082, (val) => val);

const app = express();

app.disable("x-powered-by");
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("X-XSS-Protection", "1; mode=block");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  next();
});

app.use(express.json({ limit: "1mb" }));

const loginAttempts = new Map();
const RATE_LIMIT_WINDOW = 15 * 60 * 1000;
const RATE_LIMIT_MAX = 10;

function rateLimitLogin(req, res, next) {
  const key = req.ip || req.connection.remoteAddress;
  const now = Date.now();
  const entry = loginAttempts.get(key);

  if (entry && now - entry.start < RATE_LIMIT_WINDOW) {
    if (entry.count >= RATE_LIMIT_MAX) {
      return res.status(429).json({
        mensagem: "Muitas tentativas de login. Aguarde 15 minutos.",
      });
    }
    entry.count++;
  } else {
    loginAttempts.set(key, { start: now, count: 1 });
  }

  if (loginAttempts.size > 10000) {
    for (const [k, v] of loginAttempts) {
      if (now - v.start > RATE_LIMIT_WINDOW) loginAttempts.delete(k);
    }
  }

  next();
}

app.use(
  cors({
    origin: process.env.FRONTEND_ORIGIN || "http://localhost:85",
    credentials: true,
  })
);

const JWT_SECRET = process.env.JWT_SECRET || (() => { throw new Error("JWT_SECRET nao definido no .env"); })();
const PORT = process.env.PORT || 3001;
const TOKEN_EXPIRY = "8h";

const ORACLE_HOST = process.env.ORACLE_MV_HOST || "SEU_SERVIDOR";
const ORACLE_PORT = process.env.ORACLE_MV_PORT || "1521";
const ORACLE_SERVICE = process.env.ORACLE_MV_SERVICE || "";
const ORACLE_USER = process.env.ORACLE_MV_USER || "";
const ORACLE_PASS = process.env.ORACLE_MV_PASSWORD || "";

const ADMIN_LOCAL_USER = String(process.env.ADMIN_USERNAME || "admin")
  .trim()
  .toUpperCase()
  .replace(/[^A-Z0-9_]/g, "");
const ADMIN_LOCAL_PASSWORD = process.env.ADMIN_PASSWORD || null;

const pgPool = new Pool({
  host: process.env.PG_HOST || "postgres",
  port: Number(process.env.PG_PORT || 5432),
  database: process.env.PG_DATABASE || "farmacia",
  user: process.env.PG_USER || "farmacia",
  password: process.env.PG_PASSWORD || "",
  max: 10,
});

pgPool.on("error", (err) => {
  console.error("[POSTGRES] Erro de pool:", err.message);
});

async function garantirAdminLocal() {
  if (!ADMIN_LOCAL_PASSWORD) {
    console.warn(
      "[ADMIN-LOCAL] ADMIN_PASSWORD nao definido no .env - admin de emergencia nao foi criado/atualizado."
    );
    return;
  }

  await pgPool.query(
    "ALTER TABLE usuarios_perfis ADD COLUMN IF NOT EXISTS senha_hash TEXT"
  );

  const hash = await bcrypt.hash(ADMIN_LOCAL_PASSWORD, 12);

  await pgPool.query(
    `
    INSERT INTO usuarios_perfis (cd_usuario, nome, perfil, ativo, senha_hash)
    VALUES ($1, $2, 'ADMIN', true, $3)
    ON CONFLICT (cd_usuario) DO UPDATE
      SET senha_hash = EXCLUDED.senha_hash,
          perfil = 'ADMIN',
          ativo = true,
          atualizado_em = now()
    `,
    [ADMIN_LOCAL_USER, "Administrador Local (Emergencia)", hash]
  );

  console.log(
    `[ADMIN-LOCAL] Usuario de emergencia '${ADMIN_LOCAL_USER}' pronto (login local, independente de AD/Oracle).`
  );
}

let oraclePool;

async function getOraclePool() {
  if (oraclePool) return oraclePool;

  const connectString = `${ORACLE_HOST}:${ORACLE_PORT}/${ORACLE_SERVICE}`;

  oraclePool = await oracledb.createPool({
    connectString,
    user: ORACLE_USER,
    password: ORACLE_PASS,
    poolMin: 1,
    poolMax: 5,
    poolIncrement: 1,
  });

  return oraclePool;
}

async function validarMV(cdUsuario, senha) {
  const pool = await getOraclePool();
  let conn;

  try {
    conn = await pool.getConnection();

    const raw = (cdUsuario.toUpperCase() + senha.toUpperCase())
      .substring(0, 30)
      .padEnd(30, "K");

    const result = await conn.execute(
      `
      SELECT
        U.CD_USUARIO,
        U.NM_USUARIO,
        U.DS_EMAIL,
        CASE
          WHEN DBASGU.CRIPTO_DESCRIPTO(:rawparam, 'SMVCRIPTOS') = U.CD_SENHA
          THEN 1
          ELSE 0
        END AS SENHA_VALIDA
      FROM DBASGU.USUARIOS U
      WHERE U.CD_USUARIO = :cdusuario
      `,
      {
        rawparam: raw,
        cdusuario: cdUsuario.toUpperCase(),
      },
      {
        outFormat: oracledb.OUT_FORMAT_OBJECT,
      }
    );

    if (!result.rows || result.rows.length === 0) return null;

    const row = result.rows[0];

    if (Number(row.SENHA_VALIDA) !== 1) return null;

    return {
      cd_usuario: row.CD_USUARIO,
      nome: row.NM_USUARIO,
      email: row.DS_EMAIL || null,
    };
  } finally {
    if (conn) await conn.close();
  }
}

async function buscarAtendimentoMV(nrAtendimento) {
  const pool = await getOraclePool();
  let conn;

  try {
    conn = await pool.getConnection();

    const result = await conn.execute(
      `
      SELECT
        a.cd_atendimento,
        p.nm_paciente,
        p.cd_paciente,
        TO_CHAR(p.dt_nascimento, 'YYYY-MM-DD') AS dt_nascimento,
        TRUNC(MONTHS_BETWEEN(SYSDATE, p.dt_nascimento) / 12) AS idade,
        c.nm_convenio,
        l.ds_leito,
        u.ds_unid_int,
        pr.nm_prestador AS medico
      FROM atendime a
      JOIN paciente p
        ON p.cd_paciente = a.cd_paciente
      LEFT JOIN convenio c
        ON c.cd_convenio = a.cd_convenio
      LEFT JOIN leito l
        ON l.cd_leito = a.cd_leito
      LEFT JOIN unid_int u
        ON u.cd_unid_int = l.cd_unid_int
      LEFT JOIN prestador pr
        ON pr.cd_prestador = a.cd_prestador
      WHERE a.cd_atendimento = :nratend
      FETCH FIRST 1 ROWS ONLY
      `,
      {
        nratend: Number(nrAtendimento),
      },
      {
        outFormat: oracledb.OUT_FORMAT_OBJECT,
      }
    );

    if (!result.rows || result.rows.length === 0) return null;

    const row = result.rows[0];

    return {
      atendimento:    String(row.CD_ATENDIMENTO),
      paciente:       row.NM_PACIENTE || "",
      cd_paciente:    row.CD_PACIENTE ? String(row.CD_PACIENTE) : null,
      leito:          row.DS_LEITO || "",
      enfermaria:     row.DS_UNID_INT || "",
      convenio:       row.NM_CONVENIO || "",
      dt_nascimento:  row.DT_NASCIMENTO || null,
      idade:          row.IDADE != null ? Number(row.IDADE) : null,
      medico:         row.MEDICO || "",
      diagnostico:    "",
    };
  } finally {
    if (conn) await conn.close();
  }
}

async function buscarOuCriarPerfil(cdUsuario, nome, email) {
  const cd = cdUsuario.toUpperCase();
  const nomeReal = nome && String(nome).trim() ? String(nome).trim() : null;

  const result = await pgPool.query(
    "SELECT perfil, ativo, nome FROM usuarios_perfis WHERE cd_usuario = $1",
    [cd]
  );

  if (result.rows.length > 0) {
    const usuarioPerfil = result.rows[0];

    if (usuarioPerfil.ativo === false) {
      return { perfil: "BLOQUEADO", ativo: false };
    }

    const nomeAtual = usuarioPerfil.nome;
    const nomeEhCodigo = !nomeAtual || nomeAtual === cd;
    if (nomeReal && (nomeEhCodigo || nomeAtual !== nomeReal)) {
      await pgPool.query(
        "UPDATE usuarios_perfis SET nome = $1, atualizado_em = now() WHERE cd_usuario = $2",
        [nomeReal, cd]
      );
    }

    return {
      perfil: usuarioPerfil.perfil || "VISUALIZADOR",
      ativo: true,
    };
  }

  await pgPool.query(
    `
    INSERT INTO usuarios_perfis (cd_usuario, nome, perfil, ativo)
    VALUES ($1, $2, $3, true)
    ON CONFLICT (cd_usuario) DO NOTHING
    `,
    [cd, nomeReal || cd, "VISUALIZADOR"]
  );

  return {
    perfil: "VISUALIZADOR",
    ativo: true,
  };
}

function autenticar(req, res, next) {
  const auth = req.headers.authorization;

  if (!auth || !auth.startsWith("Bearer ")) {
    return res.status(401).json({ mensagem: "Nao autenticado." });
  }

  try {
    req.user = jwt.verify(auth.replace("Bearer ", ""), JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({ mensagem: "Sessao expirada. Faca login novamente." });
  }
}

function somenteAdmin(req, res, next) {
  if (req.user?.perfil !== "ADMIN") {
    return res.status(403).json({ mensagem: "Acesso permitido apenas para ADMIN." });
  }

  next();
}

app.post("/api/auth/login", rateLimitLogin, async (req, res) => {
  const { usuario, senha } = req.body;

  if (!usuario || !senha) {
    return res.status(400).json({ mensagem: "Usuario e senha sao obrigatorios." });
  }

  const cd = String(usuario).trim().toUpperCase().replace(/[^A-Z0-9_]/g, "");

  if (!cd || cd.length > 30) {
    return res.status(401).json({ mensagem: "Usuario ou senha invalidos." });
  }

  try {
    const localCheck = await pgPool.query(
      "SELECT nome, perfil, ativo, senha_hash FROM usuarios_perfis WHERE cd_usuario = $1 AND senha_hash IS NOT NULL",
      [cd]
    );

    if (localCheck.rows.length > 0) {
      const userLocal = localCheck.rows[0];

      if (userLocal.ativo === false) {
        return res.status(403).json({ mensagem: "Usuario sem permissao de acesso ao sistema." });
      }

      const senhaOk = await bcrypt.compare(String(senha), userLocal.senha_hash);

      if (!senhaOk) {
        return res.status(401).json({ mensagem: "Usuario ou senha invalidos." });
      }

      const perfil = userLocal.perfil || "ADMIN";

      const token = jwt.sign(
        {
          sub: cd,
          usuario: cd,
          nome: userLocal.nome || cd,
          email: null,
          perfil,
          origem: "local",
        },
        JWT_SECRET,
        { expiresIn: TOKEN_EXPIRY }
      );

      return res.json({
        id: cd,
        usuario: cd,
        nome: userLocal.nome || cd,
        email: null,
        perfil,
        token,
      });
    }

    const dados = await validarMV(cd, String(senha));

    if (!dados) {
      return res.status(401).json({ mensagem: "Usuario ou senha invalidos." });
    }

    const perfilInfo = await buscarOuCriarPerfil(cd, dados.nome, dados.email);

    if (perfilInfo.ativo === false || perfilInfo.perfil === "BLOQUEADO") {
      return res.status(403).json({ mensagem: "Usuario sem permissao de acesso ao sistema." });
    }

    const perfil = perfilInfo.perfil || "VISUALIZADOR";

    const token = jwt.sign(
      {
        sub: cd,
        usuario: cd,
        nome: dados.nome,
        email: dados.email,
        perfil,
      },
      JWT_SECRET,
      { expiresIn: TOKEN_EXPIRY }
    );

    return res.json({
      id: cd,
      usuario: cd,
      nome: dados.nome,
      email: dados.email,
      perfil,
      token,
    });
  } catch (err) {
    console.error("[AUTH] Erro:", err.message);
    return res.status(500).json({
      mensagem: "Erro de conexao com o banco de dados.",
      detalhe: err.message,
    });
  }
});

app.post("/api/auth/logout", (_req, res) => {
  res.json({ ok: true });
});

app.get("/api/auth/me", autenticar, (req, res) => {
  res.json(req.user);
});

app.get("/api/atendimento/:nr", autenticar, async (req, res) => {
  const nr = String(req.params.nr).trim().replace(/\D/g, "");

  if (!nr || nr.length > 20) {
    return res.status(400).json({ mensagem: "Numero de atendimento invalido." });
  }

  try {
    const dados = await buscarAtendimentoMV(nr);

    if (!dados) {
      return res.status(404).json({ mensagem: "Atendimento nao encontrado no MV." });
    }

    return res.json(dados);
  } catch (err) {
    console.error("[ATENDIMENTO] Erro ao buscar no Oracle:", err.message);
    return res.status(500).json({
      mensagem: "Erro ao consultar atendimento no MV.",
      detalhe: err.message,
    });
  }
});

app.get("/api/usuarios-perfis", autenticar, somenteAdmin, async (_req, res) => {
  const r = await pgPool.query(
    `
    SELECT cd_usuario, nome, perfil, ativo, criado_em, atualizado_em
    FROM usuarios_perfis
    ORDER BY nome NULLS LAST, cd_usuario
    `
  );

  res.json(r.rows);
});

app.post("/api/usuarios-perfis", autenticar, somenteAdmin, async (req, res) => {
  const { cd_usuario, nome, perfil, ativo } = req.body;

  if (!cd_usuario) {
    return res.status(400).json({ mensagem: "cd_usuario e obrigatorio." });
  }

  const cd = String(cd_usuario).trim().toUpperCase();

  const perfilFinal = String(perfil || "VISUALIZADOR").toUpperCase();

  if (!["ADMIN", "FARMACIA", "EDITOR", "VISUALIZADOR"].includes(perfilFinal)) {
    return res.status(400).json({ mensagem: "Perfil invalido." });
  }

  const r = await pgPool.query(
    `
    INSERT INTO usuarios_perfis (cd_usuario, nome, perfil, ativo)
    VALUES ($1, $2, $3, $4)
    ON CONFLICT (cd_usuario) DO UPDATE
      SET nome = EXCLUDED.nome,
          perfil = EXCLUDED.perfil,
          ativo = EXCLUDED.ativo,
          atualizado_em = now()
    RETURNING *
    `,
    [cd, nome || cd, perfilFinal, ativo ?? true]
  );

  res.status(201).json(r.rows[0]);
});

app.put("/api/usuarios-perfis/:cd_usuario", autenticar, somenteAdmin, async (req, res) => {
  const cd = String(req.params.cd_usuario).trim().toUpperCase();
  const { nome, perfil, ativo } = req.body;

  const perfilFinal = String(perfil || "VISUALIZADOR").toUpperCase();

  if (!["ADMIN", "FARMACIA", "EDITOR", "VISUALIZADOR"].includes(perfilFinal)) {
    return res.status(400).json({ mensagem: "Perfil invalido." });
  }

  const atual = await pgPool.query("SELECT nome FROM usuarios_perfis WHERE cd_usuario = $1", [cd]);
  const nomeAtual = atual.rows[0]?.nome || cd;

  const r = await pgPool.query(
    `
    UPDATE usuarios_perfis
       SET nome = $1,
           perfil = $2,
           ativo = $3,
           atualizado_em = now()
     WHERE cd_usuario = $4
     RETURNING *
    `,
    [nome && String(nome).trim() ? String(nome).trim() : nomeAtual, perfilFinal, ativo ?? true, cd]
  );

  if (!r.rows.length) {
    return res.status(404).json({ mensagem: "Usuario nao encontrado." });
  }

  res.json(r.rows[0]);
});

app.get("/api/antibioticos", autenticar, async (_req, res) => {
  const r = await pgPool.query("SELECT * FROM antibioticos ORDER BY nome");
  res.json(r.rows);
});

app.post("/api/antibioticos", autenticar, async (req, res) => {
  const { nome, apresentacao, unidade_medida, valor_unitario, ativo, criado_por, alterado_por } = req.body;

  if (!nome || !nome.trim()) {
    return res.status(400).json({ mensagem: "Nome e obrigatorio" });
  }

  const r = await pgPool.query(
    `
    INSERT INTO antibioticos
      (nome, apresentacao, unidade_medida, valor_unitario, ativo, criado_por, alterado_por)
    VALUES
      ($1, $2, $3, $4, $5, $6, $7)
    RETURNING *
    `,
    [nome.trim(), apresentacao, unidade_medida, valor_unitario ?? 0, ativo ?? true, criado_por, alterado_por]
  );

  res.status(201).json(r.rows[0]);
});

app.put("/api/antibioticos/:id", autenticar, async (req, res) => {
  const { nome, apresentacao, unidade_medida, valor_unitario, ativo, alterado_por } = req.body;

  const r = await pgPool.query(
    `
    UPDATE antibioticos
       SET nome=$1,
           apresentacao=$2,
           unidade_medida=$3,
           valor_unitario=$4,
           ativo=$5,
           alterado_por=$6,
           atualizado_em=now()
     WHERE id=$7
     RETURNING *
    `,
    [nome, apresentacao, unidade_medida, valor_unitario, ativo, alterado_por, req.params.id]
  );

  if (!r.rows.length) {
    return res.status(404).json({ mensagem: "Nao encontrado" });
  }

  res.json(r.rows[0]);
});

app.delete("/api/antibioticos/:id", autenticar, async (req, res) => {
  try {
    await pgPool.query("DELETE FROM antibioticos WHERE id=$1", [req.params.id]);
    res.json({ ok: true });
  } catch {
    res.status(400).json({ mensagem: "Nao foi possivel excluir. Verifique registros vinculados." });
  }
});

app.get("/api/uso-antibiotico", autenticar, async (req, res) => {
  try {
    const { fields, page, limit, data_i, data_f, status, search, enfermaria } = req.query;

    if (fields === "dashboard") {
      const r = await pgPool.query(`
        SELECT id, data_inicio, paciente, atendimento, antibiotico_nome,
               farmaceutico, convenio, enfermaria, valor_total, status,
               periodo_dias, diagnostico, quantidade_utilizada, leito,
               data_termino, valor_unitario
          FROM uso_antibiotico
         ORDER BY data_inicio ASC
      `);
      return res.json(r.rows);
    }

    if (fields === "relatorio") {
      const r = await pgPool.query(`
        SELECT data_inicio, paciente, antibiotico_nome, enfermaria,
               convenio, diagnostico, quantidade_utilizada, valor_total
          FROM uso_antibiotico
      `);
      return res.json(r.rows);
    }

    const pageNum  = Math.max(1, parseInt(page)  || 1);
    const pageSize = Math.min(100, Math.max(10, parseInt(limit) || 50));
    const offset   = (pageNum - 1) * pageSize;

    const conditions = [];
    const params     = [];
    let   p          = 1;

    if (data_i) { conditions.push(`data_inicio >= $${p++}::date`); params.push(data_i); }
    if (data_f) { conditions.push(`data_inicio <= $${p++}::date`); params.push(data_f); }
    if (status && status !== "todos") { conditions.push(`status = $${p++}`); params.push(status); }
    if (enfermaria) { conditions.push(`UPPER(enfermaria) LIKE $${p++}`); params.push(`%${enfermaria.toUpperCase()}%`); }
    if (search) {
      conditions.push(`(UPPER(paciente) LIKE $${p} OR UPPER(antibiotico_nome) LIKE $${p} OR atendimento LIKE $${p} OR UPPER(farmaceutico) LIKE $${p})`);
      params.push(`%${search.toUpperCase()}%`);
      p++;
    }

    const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

    const countResult = await pgPool.query(
      `SELECT COUNT(*) FROM uso_antibiotico ${where}`,
      params
    );
    const total = parseInt(countResult.rows[0].count);

    const dataResult = await pgPool.query(
      `SELECT * FROM uso_antibiotico ${where}
       ORDER BY data_inicio DESC, criado_em DESC
       LIMIT $${p} OFFSET $${p+1}`,
      [...params, pageSize, offset]
    );

    res.json({
      data:       dataResult.rows,
      total,
      page:       pageNum,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    });
  } catch (err) {
    console.error("[USO-ANTIBIOTICO] Erro ao listar:", err.message);
    res.status(500).json({
      mensagem: "Erro ao buscar registros de uso de antibiotico.",
      detalhe: err.message,
    });
  }
});

app.post("/api/uso-antibiotico", autenticar, async (req, res) => {
  const {
    data_registro,
    farmaceutico,
    atendimento,
    paciente,
    antibiotico_id,
    antibiotico_nome,
    intervalo_horas,
    data_inicio,
    data_termino,
    convenio,
    diagnostico,
    enfermaria,
    leito,
    periodo_dias,
    quantidade_utilizada,
    valor_unitario,
    valor_total,
    status,
    criado_por,
    alterado_por,
  } = req.body;

  if (!paciente || !paciente.trim()) return res.status(400).json({ mensagem: "Paciente e obrigatorio" });
  if (!atendimento || !atendimento.trim()) return res.status(400).json({ mensagem: "Atendimento e obrigatorio" });
  if (!farmaceutico || !farmaceutico.trim()) return res.status(400).json({ mensagem: "Farmaceutico e obrigatorio" });
  if (!antibiotico_id) return res.status(400).json({ mensagem: "Antibiotico e obrigatorio" });
  if (!diagnostico || !String(diagnostico).trim()) return res.status(400).json({ mensagem: "Diagnostico e obrigatorio" });
  if (periodo_dias == null || Number(periodo_dias) < 0) {
    return res.status(400).json({ mensagem: "Periodo nao pode ser negativo." });
  }
  if (Number(periodo_dias) > 7) {
    return res.status(400).json({ mensagem: "Periodo maximo permitido e de 7 dias. Procure a responsavel pela farmacia para prosseguir." });
  }

  const r = await pgPool.query(
    `
    INSERT INTO uso_antibiotico
      (data_registro, farmaceutico, atendimento, paciente, antibiotico_id, antibiotico_nome,
       intervalo_horas, data_inicio, data_termino, convenio, diagnostico, enfermaria, leito,
       periodo_dias, quantidade_utilizada, valor_unitario, valor_total, status, criado_por, alterado_por)
    VALUES
      ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)
    RETURNING *
    `,
    [
      data_registro,
      farmaceutico,
      atendimento,
      paciente,
      antibiotico_id,
      antibiotico_nome,
      intervalo_horas,
      data_inicio,
      data_termino,
      convenio || null,
      diagnostico || null,
      enfermaria || null,
      leito || null,
      periodo_dias,
      quantidade_utilizada,
      valor_unitario,
      valor_total,
      status,
      criado_por,
      alterado_por,
    ]
  );

  res.status(201).json(r.rows[0]);
});

app.put("/api/uso-antibiotico/:id", autenticar, async (req, res) => {
  const {
    data_registro,
    farmaceutico,
    atendimento,
    paciente,
    antibiotico_id,
    antibiotico_nome,
    intervalo_horas,
    data_inicio,
    data_termino,
    convenio,
    diagnostico,
    enfermaria,
    leito,
    periodo_dias,
    quantidade_utilizada,
    valor_unitario,
    valor_total,
    status,
    alterado_por,
  } = req.body;

  if (periodo_dias == null || Number(periodo_dias) < 0) {
    return res.status(400).json({ mensagem: "Periodo nao pode ser negativo." });
  }
  if (Number(periodo_dias) > 7) {
    return res.status(400).json({ mensagem: "Periodo maximo permitido e de 7 dias. Procure a responsavel pela farmacia para prosseguir." });
  }

  const r = await pgPool.query(
    `
    UPDATE uso_antibiotico SET
      data_registro=$1,
      farmaceutico=$2,
      atendimento=$3,
      paciente=$4,
      antibiotico_id=$5,
      antibiotico_nome=$6,
      intervalo_horas=$7,
      data_inicio=$8,
      data_termino=$9,
      convenio=$10,
      diagnostico=$11,
      enfermaria=$12,
      leito=$13,
      periodo_dias=$14,
      quantidade_utilizada=$15,
      valor_unitario=$16,
      valor_total=$17,
      status=$18,
      alterado_por=$19,
      atualizado_em=now()
    WHERE id=$20
    RETURNING *
    `,
    [
      data_registro,
      farmaceutico,
      atendimento,
      paciente,
      antibiotico_id,
      antibiotico_nome,
      intervalo_horas,
      data_inicio,
      data_termino,
      convenio || null,
      diagnostico || null,
      enfermaria || null,
      leito || null,
      periodo_dias,
      quantidade_utilizada,
      valor_unitario,
      valor_total,
      status,
      alterado_por,
      req.params.id,
    ]
  );

  if (!r.rows.length) {
    return res.status(404).json({ mensagem: "Nao encontrado" });
  }

  res.json(r.rows[0]);
});

app.delete("/api/uso-antibiotico/:id", autenticar, async (req, res) => {
  await pgPool.query("DELETE FROM uso_antibiotico WHERE id=$1", [req.params.id]);
  res.json({ ok: true });
});

app.get("/api/dispensacao-tiras", autenticar, async (req, res) => {
  const { fields } = req.query;

  if (fields === "relatorio") {
    const r = await pgPool.query(`
      SELECT data, setor, quantidade
        FROM dispensacao_tiras
       ORDER BY data DESC
    `);
    return res.json(r.rows);
  }

  const r = await pgPool.query("SELECT * FROM dispensacao_tiras ORDER BY data DESC");
  res.json(r.rows);
});

app.post("/api/dispensacao-tiras", autenticar, async (req, res) => {
  const { data, setor, quantidade, observacao, criado_por, alterado_por } = req.body;

  if (!setor) {
    return res.status(400).json({ mensagem: "Setor e obrigatorio" });
  }

  const r = await pgPool.query(
    `
    INSERT INTO dispensacao_tiras
      (data, setor, quantidade, observacao, criado_por, alterado_por)
    VALUES
      ($1, $2, $3, $4, $5, $6)
    RETURNING *
    `,
    [data, setor, quantidade ?? 0, observacao || null, criado_por, alterado_por]
  );

  res.status(201).json(r.rows[0]);
});

app.put("/api/dispensacao-tiras/:id", autenticar, async (req, res) => {
  const { data, setor, quantidade, observacao, alterado_por } = req.body;

  const r = await pgPool.query(
    `
    UPDATE dispensacao_tiras
       SET data=$1,
           setor=$2,
           quantidade=$3,
           observacao=$4,
           alterado_por=$5,
           atualizado_em=now()
     WHERE id=$6
     RETURNING *
    `,
    [data, setor, quantidade, observacao || null, alterado_por, req.params.id]
  );

  if (!r.rows.length) {
    return res.status(404).json({ mensagem: "Nao encontrado" });
  }

  res.json(r.rows[0]);
});

app.delete("/api/dispensacao-tiras/:id", autenticar, async (req, res) => {
  await pgPool.query("DELETE FROM dispensacao_tiras WHERE id=$1", [req.params.id]);
  res.json({ ok: true });
});

app.get("/api/health", async (_req, res) => {
  res.json({ ok: true, service: "farmacia-backend" });
});

app.use((err, _req, res, _next) => {
  console.error("[BACKEND]", err.message);
  res.status(500).json({ mensagem: "Erro interno do servidor." });
});

app.listen(PORT, async () => {
  console.log(`[BACKEND] API rodando na porta ${PORT}`);

  try {
    await pgPool.query("SELECT 1");
    console.log("[POSTGRES] Conexao OK");
    await garantirAdminLocal();
  } catch (err) {
    console.error("[POSTGRES] Aviso: nao conectou na inicializacao.", err.message);
  }

  try {
    await getOraclePool();
    console.log("[ORACLE] Pool criado — pronto para autenticar via SouMV");
    console.log(`[ORACLE] DSN: ${ORACLE_HOST}:${ORACLE_PORT}/${ORACLE_SERVICE}`);
  } catch (err) {
    console.error("[ORACLE] Aviso: Oracle nao disponivel na inicializacao.", err.message);
  }
});
