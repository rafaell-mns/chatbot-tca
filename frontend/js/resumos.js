(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const individualButton = $("individual-summary-button");
  const integratedButton = $("integrated-summary-button");
  const historyContainer = $("summary-history-list");
  const feedback = $("summary-feedback");

  if (!individualButton || !integratedButton || !historyContainer || !feedback) return;

  let selectedIds = [];
  let generating = false;

  function setFeedback(message, isError = false) {
    feedback.textContent = message;
    feedback.classList.toggle("error", isError);
  }

  function formatDate(value) {
    if (!value) return "Data não informada";
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? "Data não informada"
      : date.toLocaleString("pt-BR");
  }

  function updateButtons() {
    const individualValid = selectedIds.length === 1;
    const integratedValid = selectedIds.length >= 2 && selectedIds.length <= 10;

    individualButton.disabled = generating || !individualValid;
    integratedButton.disabled = generating || !integratedValid;

    $("individual-summary-hint").textContent = individualValid
      ? "Um documento selecionado. Pronto para gerar."
      : "Selecione exatamente um documento.";
    $("integrated-summary-hint").textContent = integratedValid
      ? `${selectedIds.length} documentos selecionados. Pronto para gerar.`
      : "Selecione de 2 a 10 documentos.";
  }

  function setGenerating(value) {
    generating = value;
    individualButton.textContent = value ? "Gerando..." : "Gerar resumo individual";
    integratedButton.textContent = value ? "Gerando..." : "Gerar resumo integrado";
    updateButtons();
  }

  function renderSummaryContent(summary) {
    let viewer = $("summary-viewer");
    if (!viewer) {
      viewer = document.createElement("section");
      viewer.id = "summary-viewer";
      viewer.className = "summary-viewer";
      historyContainer.parentElement.insertBefore(viewer, historyContainer);
    }

    viewer.replaceChildren();
    const heading = document.createElement("h3");
    heading.textContent = summary.tipo === "integrado" ? "Resumo integrado" : "Resumo individual";

    const metadata = document.createElement("p");
    metadata.className = "summary-metadata";
    const names = (summary.arquivos || []).map((file) => file.nome_original).join(", ");
    metadata.textContent = `${formatDate(summary.criado_em)}${names ? ` · ${names}` : ""}`;

    const content = document.createElement("div");
    content.className = "summary-content";
    content.textContent = summary.conteudo || "Este resumo não possui conteúdo.";

    viewer.append(heading, metadata, content);
    viewer.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  async function openSummary(summaryId) {
    try {
      const summary = await AppAPI.request(`/resumos/${summaryId}`);
      renderSummaryContent(summary);
      setFeedback("Resumo carregado.");
    } catch (error) {
      setFeedback(`Não foi possível abrir o resumo: ${error.message}`, true);
    }
  }

  async function deleteSummary(summary) {
    const confirmed = window.confirm("Deseja excluir este resumo do histórico?");
    if (!confirmed) return;

    try {
      await AppAPI.request(`/resumos/${summary.id}`, { method: "DELETE" });
      if ($("summary-viewer")) $("summary-viewer").remove();
      setFeedback("Resumo excluído com sucesso.");
      await loadSummaries();
    } catch (error) {
      setFeedback(`Não foi possível excluir o resumo: ${error.message}`, true);
    }
  }

  function renderHistory(summaries) {
    historyContainer.replaceChildren();

    if (!summaries.length) {
      historyContainer.className = "empty-state";
      const strong = document.createElement("strong");
      strong.textContent = "Nenhum resumo disponível.";
      historyContainer.append(strong, document.createTextNode("Seus resumos gerados aparecerão aqui."));
      return;
    }

    historyContainer.className = "summary-history-list";
    summaries.forEach((summary) => {
      const item = document.createElement("article");
      item.className = "summary-history-item";

      const details = document.createElement("div");
      details.className = "summary-history-details";
      const title = document.createElement("strong");
      title.textContent = summary.tipo === "integrado" ? "Resumo integrado" : "Resumo individual";
      const files = document.createElement("small");
      files.textContent = (summary.arquivos || []).map((file) => file.nome_original).join(", ") || "Documento não identificado";
      const date = document.createElement("small");
      date.textContent = formatDate(summary.criado_em);
      details.append(title, files, date);

      const actions = document.createElement("div");
      actions.className = "summary-history-actions";
      const viewButton = document.createElement("button");
      viewButton.type = "button";
      viewButton.className = "secondary-button compact";
      viewButton.textContent = "Visualizar";
      viewButton.addEventListener("click", () => openSummary(summary.id));
      const deleteButton = document.createElement("button");
      deleteButton.type = "button";
      deleteButton.className = "icon-button danger";
      deleteButton.textContent = "Excluir";
      deleteButton.addEventListener("click", () => deleteSummary(summary));
      actions.append(viewButton, deleteButton);
      item.append(details, actions);
      historyContainer.appendChild(item);
    });
  }

  async function loadSummaries() {
    historyContainer.textContent = "Carregando histórico...";
    historyContainer.className = "loading-state";
    try {
      const result = await AppAPI.request("/resumos?limit=100&offset=0");
      renderHistory(Array.isArray(result) ? result : []);
    } catch (error) {
      historyContainer.className = "empty-state";
      historyContainer.textContent = `Não foi possível carregar o histórico: ${error.message}`;
    }
  }

  async function generateIndividual() {
    if (selectedIds.length !== 1 || generating) return;
    setGenerating(true);
    setFeedback("Gerando resumo individual. Isso pode levar alguns instantes...");
    try {
      const summary = await AppAPI.request("/resumos/individual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ arquivo_id: selectedIds[0], regenerar: false })
      });
      renderSummaryContent(summary);
      setFeedback("Resumo individual gerado com sucesso.");
      await loadSummaries();
    } catch (error) {
      setFeedback(`Falha ao gerar resumo individual: ${error.message}`, true);
    } finally {
      setGenerating(false);
    }
  }

  async function generateIntegrated() {
    if (selectedIds.length < 2 || selectedIds.length > 10 || generating) return;
    setGenerating(true);
    setFeedback("Gerando resumo integrado. O processamento pode levar alguns instantes...");
    try {
      const summary = await AppAPI.request("/resumos/integrado", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ arquivo_ids: selectedIds })
      });
      renderSummaryContent(summary);
      setFeedback("Resumo integrado gerado com sucesso.");
      await loadSummaries();
    } catch (error) {
      setFeedback(`Falha ao gerar resumo integrado: ${error.message}`, true);
    } finally {
      setGenerating(false);
    }
  }

  window.addEventListener("document-selection-change", (event) => {
    selectedIds = event.detail?.ids || [];
    updateButtons();
  });

  individualButton.addEventListener("click", generateIndividual);
  integratedButton.addEventListener("click", generateIntegrated);

  selectedIds = window.DocumentosApp?.getSelectedIds() || [];
  updateButtons();
  loadSummaries();
})();
