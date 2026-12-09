# Detecção Preditiva de Intrusões em Redes — KNN & SVM (UNSW-NB15)

Aplicação simplificada de ciência de dados preditiva para detecção de intrusões em redes de computadores usando o dataset **UNSW-NB15** (`unsw_train.csv` e `unsw_test.csv`), comparando dois modelos clássicos e intuitivos: **SVM (Support Vector Machine)** e **KNN (K-Nearest Neighbors)**.

Fonte do dataset: https://www.kaggle.com/datasets/primus11/unsw-nb15-dataset

---

## 1. Arquitetura Simplificada

- **Backend (Python 3.12 + FastAPI + Scikit-Learn)**:
  - Pré-processamento único ajustado exclusivamente no conjunto de treino (`StandardScaler` para 39 variáveis numéricas + `OneHotEncoder` limitado às 12 categorias mais frequentes para `proto`, `service` e `state`), evitando *data leakage*.
  - **SVM (`CalibratedClassifierCV(LinearSVC)`)**: encontra a fronteira linear de margem máxima e calibra as probabilidades para análise de curva ROC e ponto de corte.
  - **KNN (`KNeighborsClassifier`, `k=11`, `weights="distance"`)**: classifica cada fluxo com base nos 11 vizinhos mais próximos no espaço padronizado.
  - **Variáveis Mais Importantes**: calculadas de forma justa e idêntica nos dois modelos por **Importância por Permutação** (queda no AUC-ROC ao embaralhar cada variável no conjunto de teste) e confirmadas pela separação estatística (*Effect Size*) entre tráfego Normal e Ataque.
- **Frontend (React 18 + TypeScript + Tailwind CSS + Recharts + Nginx)**:
  - Interface web limpa e amigável em 3 abas:
    1. **Resumo**: visão direta dos indicadores e comparação SVM vs KNN.
    2. **KNN vs SVM**: curva ROC, variáveis mais importantes com explicação passo a passo da metodologia, ajuste de ponto de corte e matriz de confusão.
    3. **Explorar Dados**: distribuição por protocolo, `sttl`, serviços e tabela pesquisável de médias e medianas.

---

## 2. Como Executar com Docker Compose

```bash
docker compose up --build -d
```

Acessos padrão:
- **Interface Web**: http://localhost:3080
- **API REST**: http://localhost:8000
- **Swagger (OpenAPI)**: http://localhost:8000/docs

Para reiniciar limpando o cache de artefatos treinados:

```bash
docker compose down -v
docker compose up --build -d
```

---

## 3. Endpoints da API

| Método | Endpoint | Descrição |
| :--- | :--- | :--- |
| `GET` | `/api/v1/health` | Status da API e modelos carregados (`svm`, `knn`) |
| `GET` | `/api/v1/overview` | Resumo executivo, comparação SVM vs KNN e categorias de tráfego |
| `GET` | `/api/v1/models/metrics` | Curvas ROC, ponto de corte, matrizes de confusão e metodologia de variáveis importantes |
| `GET` | `/api/v1/eda` | Estatísticas exploratórias da base UNSW-NB15 |
