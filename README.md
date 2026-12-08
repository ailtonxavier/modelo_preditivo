# NetSentinel ML — Plataforma Preditiva de Deteccao de Intrusao (UNSW-NB15)

Aplicacao completa de ciencia de dados preditiva orientada a deteccao de intrusoes em redes de computadores, construida sobre o dataset **UNSW-NB15** (`unsw_train.csv` e `unsw_test.csv`). A solucao combina modelagem estatistica multi-modelo, calibracao interativa de limiar de decisao, explicabilidade local baseada em SHAP e inferencia em lote, executada em arquitetura containerizada via Docker Compose.

Fonte original do dataset: https://www.kaggle.com/datasets/primus11/unsw-nb15-dataset

---

## 1. Arquitetura da Solucao

A aplicacao segue separacao estrita entre camada de servico analitico/ML (Python) e interface de visualizacao interativa (React/TypeScript), integradas por proxy reverso em Nginx:

```
+--------------------------------------------------------------+
|  Browser (http://localhost:3080)                             |
+------------------------------+-------------------------------+
                               |
                               v
+--------------------------------------------------------------+
|  Frontend Container (Dual-Stage: Node/pnpm -> Nginx Alpine)  |
|  - React 18 + TypeScript + Tailwind CSS + Recharts           |
|  - Proxy reverso /api/ -> http://backend:8000/api/           |
+------------------------------+-------------------------------+
                               |
                               v
+--------------------------------------------------------------+
|  Backend Container (Multi-Stage: Python 3.12 Slim)           |
|  - FastAPI + Uvicorn + Pydantic v2                           |
|  - Pipeline ML: LightGBM, Random Forest, Logistic Regression |
|  - Artefatos persistidos em volume Docker (/app/artifacts)   |
+------------------------------+-------------------------------+
                               |
                               v
+--------------------------------------------------------------+
|  Dados Montados em Modo Somente Leitura (/data)              |
|  - unsw_train.csv (82.332 fluxos, 42 features)               |
|  - unsw_test.csv  (175.341 fluxos, 42 features)              |
+--------------------------------------------------------------+
```

### Decisoes Tecnicas de Backend

- **FastAPI + Uvicorn + Pydantic v2**: escolhido pela alta performance assincrona, tipagem estrita nos contratos de entrada/saida e geracao automatica de especificacao OpenAPI (`/docs`).
- **Benchmark Multi-Modelo Real**:
  - **LightGBM Gradient Boosting (Binario e Multiclasse)**: algoritmo principal de producao pela eficiencia em dados tabulares heterogeneos de telemetria de rede, tratamento robusto de interacoes nao-lineares e suporte nativo a explicabilidade exata por arvore (`pred_contrib=True`, equivalente ao TreeSHAP).
  - **Random Forest Ensemble**: referencia de ensemble baseada em bagging para comparacao de variancia e estabilidade.
  - **Logistic Regression (Baseline Linear)**: pipeline com `StandardScaler` e `OneHotEncoder` para quantificar objetivamente o ganho preditivo dos modelos nao-lineares.
- **Prevencao de Data Leakage**: colunas identificadoras e alvos (`id`, `label`, `attack_cat`) sao excluidos da matriz de entrada; codificadores (`OrdinalEncoder` com tratamento seguro para categorias desconhecidas e `OneHotEncoder`/`StandardScaler`) sao ajustados exclusivamente sobre `unsw_train.csv` e apenas aplicados sobre `unsw_test.csv` e requisicoes de inferencia.
- **Persistencia de Artefatos**: na primeira inicializacao o backend treina os modelos, computa curvas ROC, Precision-Recall, analise de sensibilidade por threshold e estatisticas de EDA, salvando tudo em volume persistente (`model_artifacts`). Reinicializacoes subsequentes carregam os artefatos em menos de 1 segundo.

### Decisoes Tecnicas de Frontend

- **Gerenciamento com pnpm**: instalacao deterministica e rapida em ambiente local e no estagio de build do container.
- **Dual-Stage Docker Build**:
  - **Estagio 1 (`builder`)**: compila TypeScript e gera o bundle estatico otimizado com Vite e `pnpm` sobre `node:22-alpine`.
  - **Estagio 2 (`runtime`)**: imagem minimalista `nginx:1.27-alpine` contendo exclusivamente os arquivos estaticos gerados, compressao gzip, fallback SPA e proxy reverso para a API Python.
- **Visualizacao com Recharts**: todos os paineis graficos utilizam `recharts` (graficos de barras agrupadas/empilhadas, linhas ROC/PR/Threshold, graficos compostos volume vs taxa percentual, dispersao logaritmica e barras divergentes SHAP).

---

## 2. Funcionalidades Principais

1. **Visao Executiva**: KPIs do modelo campeao (ROC-AUC, F1-Score, Recall, Taxa de Falsos Positivos), comparativo entre os 3 algoritmos binarios, distribuicao das 10 categorias de ataque e taxa de intrusao por servico de rede.
2. **Laboratorio de Modelos**: curvas ROC e Precision-Recall comparativas, simulador interativo de limiar de decisao (`0.05` a `0.95`) com atualizacao imediata da matriz de confusao 2x2, importancia global das variaveis, avaliacao multiclasse (10 categorias com matriz de confusao 10x10) e controle de retreinamento com hiperparametros configuraveis.
3. **Analise Exploratoria de Dados (EDA)**: distribuicao por protocolo, servico e estado TCP, analise de `sttl` e `ct_state_ttl`, grafico de dispersao `log10(sbytes)` vs `log10(dbytes)` e tabela pesquisavel com estatisticas descritivas e *effect size* das 39 variaveis numericas.
4. **Simulador Preditivo e Explicabilidade (XAI)**: inferencia em tempo real a partir de amostras reais do conjunto de teste (com validacao contra o *ground truth*) ou parametros editados manualmente, exibindo probabilidade de ameaca, classificacao multiclasse, consenso entre os 3 modelos e contribuicoes locais SHAP por atributo.
5. **Inferencia em Lote (Batch Scoring)**: upload de arquivos `.csv` no formato UNSW-NB15 ou execucao imediata sobre amostras reais do `unsw_test.csv`, gerando histograma de scores de risco, distribuicao de categorias previstas, metricas de auditoria e exportacao dos resultados em CSV.

---

## 3. Estrutura do Projeto

```
preditivo/
├── docker-compose.yml          # Orquestracao backend + frontend + volume de artefatos
├── readme.md                   # Documentacao tecnica
├── unsw_train.csv              # Conjunto de treinamento (82.332 registros)
├── unsw_test.csv               # Conjunto de avaliacao out-of-sample (175.341 registros)
├── backend/
│   ├── Dockerfile              # Build multi-stage Python 3.12 Slim
│   ├── requirements.txt        # Dependencias Python fixadas
│   └── app/
│       ├── main.py             # Aplicacao FastAPI e ciclo de vida
│       ├── config.py           # Configuracoes, features e dicionario de metadados
│       ├── schemas.py          # Contratos Pydantic v2
│       ├── api/
│       │   └── routes.py       # Endpoints REST /api/v1/*
│       └── ml/
│           ├── pipeline.py     # Pre-processamento, treinamento, metricas e EDA
│           └── predictor.py    # Inferencia individual, SHAP e batch scoring
└── frontend/
    ├── Dockerfile              # Build dual-stage (Node/pnpm -> Nginx)
    ├── nginx.conf              # Configuracao SPA + proxy reverso /api/
    ├── package.json            # Dependencias gerenciadas via pnpm
    ├── pnpm-lock.yaml          # Lockfile deterministico
    ├── vite.config.ts          # Configuracao Vite + proxy de desenvolvimento
    └── src/
        ├── App.tsx
        ├── services/api.ts     # Cliente HTTP da API
        ├── types/api.ts        # Tipagem TypeScript dos payloads
        ├── components/         # Layout, KpiCard, ChartCard, Matrizes de Confusao
        └── pages/              # Overview, ModelLab, EDA, Simulator, BatchScoring
```

---

## 4. Execucao com Docker Compose (Recomendado)

### Pre-requisitos

- Docker Engine 24+ e Docker Compose v2+
- Os arquivos `unsw_train.csv` e `unsw_test.csv` presentes na raiz do projeto

### Subir a aplicacao

```bash
docker compose up --build -d
```

Na primeira execucao, o container `netsentinel-backend` executa automaticamente o treinamento completo dos modelos e salva os artefatos no volume `model_artifacts` (tempo estimado: 15 a 35 segundos, dependendo da CPU). O container `netsentinel-frontend` aguarda o healthcheck do backend ficar `healthy` antes de iniciar.

### Acessos

- **Aplicacao Web (Frontend)**: http://localhost:3080 (customizavel via `FRONTEND_PORT`)
- **API REST (Backend)**: http://localhost:8000 (customizavel via `BACKEND_PORT`)
- **Documentacao Interativa OpenAPI (Swagger)**: http://localhost:8000/docs
- **Healthcheck**: http://localhost:8000/api/v1/health

### Acompanhar logs e encerrar

```bash
# Logs em tempo real
docker compose logs -f

# Parar containers preservando modelos treinados
docker compose down

# Parar containers e limpar volume de modelos (forca novo treino)
docker compose down -v
```

---

## 5. Desenvolvimento Local (Sem Docker)

### Backend

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

### Frontend

```bash
cd frontend
pnpm install
pnpm dev
```

O servidor Vite estara disponivel em `http://localhost:5173` com proxy automatico de `/api` para `http://localhost:8000`.

---

## 6. Referencia Rapida da API

| Metodo | Endpoint | Descricao |
| :--- | :--- | :--- |
| `GET` | `/api/v1/health` | Estado da API, modelos carregados e modelo campeao |
| `GET` | `/api/v1/overview` | KPIs executivos, benchmark de modelos e resumo do dataset |
| `GET` | `/api/v1/eda` | Estatisticas exploratorias, distribuicoes e amostra de dispersao |
| `GET` | `/api/v1/models/metrics` | Curvas ROC/PR, analise de threshold, feature importance e multiclasse |
| `GET` | `/api/v1/samples` | 30 amostras estratificadas do conjunto de teste com ground truth |
| `POST` | `/api/v1/predict` | Inferencia individual com explicabilidade local SHAP e consenso |
| `POST` | `/api/v1/predict/batch` | Upload de arquivo CSV para pontuacao em lote |
| `POST` | `/api/v1/predict/batch-sample` | Pontuacao em lote sobre amostra aleatoria do `unsw_test.csv` |
| `POST` | `/api/v1/models/retrain` | Execucao sob demanda de novo ciclo de treinamento |

---

## 7. Metodologia e Dataset UNSW-NB15

O dataset UNSW-NB15 contem 42 atributos de telemetria de fluxo de rede (3 categoricos: `proto`, `service`, `state`; 39 numericos cobrindo duracao, volumes de pacotes/bytes, taxas, TTL, temporizacao TCP e agregacoes temporais) e dois alvos:

- **Classificacao Binaria (`label`)**: `0` (Trafego Normal) vs `1` (Ataque).
- **Classificacao Multiclasse (`attack_cat`)**: 10 classes (`Normal`, `Generic`, `Exploits`, `Fuzzers`, `DoS`, `Reconnaissance`, `Analysis`, `Backdoor`, `Shellcode`, `Worms`).

Os arquivos presentes no repositorio possuem `82.332` registros em `unsw_train.csv` e `175.341` registros em `unsw_test.csv`, sem valores ausentes apos normalizacao UTF-8 (remocao do BOM na coluna `id`).
