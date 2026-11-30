# Farmácia Hospitalar — Controle de Antimicrobianos

Sistema web da farmácia hospitalar para controlar o uso de antimicrobianos por paciente e a dispensação de insumos por setor, com relatórios para a farmácia e a comissão de controle de infecção.

> Sistema em produção no Hospital Beneficente Portuguesa do Pará (HBP). Código publicado como portfólio, com autorização da instituição. Dados de pacientes, credenciais e endereços internos foram removidos; os valores de configuração são exemplos.

## O problema

O controle de antibióticos era feito numa planilha compartilhada: cada farmacêutico digitava paciente, leito, convênio, diagnóstico, dose e datas à mão. Isso gerava dados duplicados e inconsistentes, nenhum registro de quem alterou o quê e um esforço grande para fechar os relatórios do mês.

## O que o sistema faz

- **Uso de antimicrobiano por paciente.** O farmacêutico informa o número do atendimento e o sistema busca paciente, convênio e leito no Soul MV. Ele completa antimicrobiano, intervalo entre doses, data de início e término, diagnóstico e situação do tratamento.
- **Cadastro de antimicrobianos** usado nos lançamentos.
- **Dispensação de tiras por setor**, com data, setor e quantidade.
- **Relatórios** com filtro por período e setor, exportação para PDF e Excel.
- **Gestão de perfis** dos usuários.
- **Backup automático** diário do banco, com retenção de 30 dias.

## Perfis de acesso

O login usa o usuário e a senha do Soul MV. O perfil é atribuído pelo administrador; quem não tem perfil entra como visualizador.

| Ação | Admin | Farmácia | Visualizador |
| --- | --- | --- | --- |
| Consultar e gerar relatórios | Sim | Sim | Sim |
| Cadastrar e editar | Sim | Sim | Não |
| Excluir | Sim | Não | Não |

## Arquitetura

```mermaid
flowchart LR
    U[Navegador] --> F[Nginx<br/>frontend React]
    F -- /api --> B[API Node/Express]
    B --> P[(PostgreSQL<br/>lançamentos e auditoria)]
    B -- leitura --> O[(Oracle Soul MV<br/>atendimento e login)]
    K[Serviço de backup] -- pg_dump diário --> P
```

## Stack

| Camada | Tecnologia |
| --- | --- |
| Frontend | React 19, TypeScript, Vite, TanStack Router, Tailwind CSS, jsPDF, SheetJS |
| Backend | Node.js, Express, `pg`, `oracledb` |
| Banco | PostgreSQL |
| Autenticação | Credenciais do Soul MV, sessão JWT, limite de tentativas no login |
| Infra | Docker Compose (frontend, backend, banco e serviço de backup), CI/CD no GitLab |

## Decisões técnicas

- **Dado do paciente vem do prontuário.** Paciente, convênio e leito são lidos do Soul MV pelo número do atendimento, eliminando a digitação que gerava a maior parte dos erros da planilha.
- **Posologia por intervalo em horas.** A frequência diária foi substituída por intervalo entre doses (`intervalo_horas`), que é como a prescrição é feita, com migration aplicada sem perda de dados.
- **Rastreabilidade simples e completa.** Todo registro grava `criado_por` e `alterado_por` com o usuário do MV, visível nas telas e nos exports.
- **Backup como serviço.** Um container dedicado roda `pg_dump` diário compactado e apaga os arquivos com mais de 30 dias, sem depender de cron no servidor.
- **Permissão mínima no Oracle.** O usuário de leitura só precisa de `SELECT` nas tabelas de usuário e de atendimento e `EXECUTE` na função de validação de senha do MV.

## Como rodar

Pré-requisitos: Docker e Docker Compose.

```bash
cp .env.example .env          # preencha Oracle, PostgreSQL e JWT_SECRET
docker compose up -d --build
docker compose ps
```

Acesse http://localhost:85.

Restaurar um backup:

```bash
docker cp farmacia_backup:/backups/<arquivo>.sql.gz .
gunzip -c <arquivo>.sql.gz | docker exec -i farmacia_postgres psql -U farmacia -d farmacia
```

## Variáveis de ambiente principais

| Variável | Descrição |
| --- | --- |
| `ORACLE_MV_HOST`, `ORACLE_MV_PORT`, `ORACLE_MV_SERVICE`, `ORACLE_MV_USER`, `ORACLE_MV_PASSWORD` | Conexão de leitura com o MV |
| `PG_DATABASE`, `PG_USER`, `PG_PASSWORD` | Banco do sistema |
| `JWT_SECRET` | Assinatura da sessão |
| `PERFIS_USUARIOS_JSON` | Perfis iniciais por usuário do MV |
| `FRONTEND_ORIGIN` | Origem permitida no CORS |

## Estrutura

```
backend/          API Express (login MV, antimicrobianos, uso, tiras, perfis)
frontend/
  src/routes/     antibioticos, uso, tiras, relatorios, usuarios, login
docker-compose.yml
```

## Autor

**Ernesto Brito Costa** — Desenvolvedor Full Stack no HBP
[LinkedIn](https://www.linkedin.com/in/ernestobritocosta) · [Portfólio](https://ernestocosta.com)
