// ======================================================
// JARVIS HUB - SCRIPT PRINCIPAL
// ======================================================

document.addEventListener("DOMContentLoaded", () => {
  // --------------------------------------------------
  // 1. RELÓGIO (HORA BR)
  // --------------------------------------------------
  function atualizarHorario() {
    const agora = new Date().toLocaleString("pt-BR", {
      timeZone: "America/Sao_Paulo",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit"
    });

    const statusTime = document.getElementById("statusTime");
    if (statusTime) {
      statusTime.textContent = agora;
    }
  }

  atualizarHorario();
  setInterval(atualizarHorario, 1000);

  // --------------------------------------------------
  // 2. ELEMENTOS DA TELA
  // --------------------------------------------------
  const videoElement = document.getElementById("webcam");
  const container = document.getElementById("container");

  const notesPanel = document.getElementById("notesPanel");
  const miniBrowser = document.getElementById("miniBrowser");
  const miniResizeHandle = document.getElementById("miniResizeHandle");

  const miniBrowserUrl = document.getElementById("miniBrowserUrl");
  const miniBrowserGo = document.getElementById("miniBrowserGo");
  const miniBrowserFrame = document.getElementById("miniBrowserFrame");
  const miniImageView = document.getElementById("miniImageView");

  const recordBtn = document.getElementById("recordBtn");
  const handCursor = document.getElementById("handCursor");

  const statusHand = document.getElementById("statusHand");
  const statusObject = document.getElementById("statusObject");
  const statusRec = document.getElementById("statusRec");

  // Verificação básica
  if (!container) {
    console.warn("Elemento #container não encontrado. O controle de mão não funcionará corretamente.");
  }
  if (!videoElement) {
    console.warn("Elemento #webcam não encontrado. A câmera não será inicializada.");
  }

  // --------------------------------------------------
  // 3. ESTADO GLOBAL
  // --------------------------------------------------
  let lastXHand = 0.5;
  let lastYHand = 0.5;
  let lastHandState = "open";

  // null, "notes", "miniMove", "miniResize"
  let grabbedObject = null;

  // --------------------------------------------------
  // 4. GRAVAÇÃO DE TELA
  // --------------------------------------------------
  let mediaRecorder = null;
  let recordedChunks = [];
  let isRecording = false;

  function atualizarTextoBotaoGravacao() {
    if (!recordBtn) return;
    recordBtn.textContent = isRecording ? "Parar gravação" : "Iniciar gravação";
  }

  function iniciarGravacaoTela() {
    if (!recordBtn) return;

    navigator.mediaDevices.getDisplayMedia({
      video: { frameRate: 30 },
      audio: false
    }).then((stream) => {
      mediaRecorder = new MediaRecorder(stream, { mimeType: "video/webm" });
      recordedChunks = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          recordedChunks.push(event.data);
        }
      };

      mediaRecorder.onstop = () => {
        const blob = new Blob(recordedChunks, { type: "video/webm" });
        const url = URL.createObjectURL(blob);

        const a = document.createElement("a");
        const dateStr = new Date().toISOString().replace(/[:.]/g, "-");
        a.href = url;
        a.download = "gravacao-" + dateStr + ".webm";
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      };

      // Se o usuário parar a captura pela UI do navegador
      const tracks = stream.getVideoTracks();
      if (tracks.length > 0) {
        tracks[0].addEventListener("ended", () => {
          if (isRecording && mediaRecorder && mediaRecorder.state !== "inactive") {
            mediaRecorder.stop();
          }
          isRecording = false;
          atualizarTextoBotaoGravacao();
          updateStatusPanel(lastHandState);
        });
      }

      mediaRecorder.start();
      isRecording = true;
      atualizarTextoBotaoGravacao();
      updateStatusPanel(lastHandState);
    }).catch((err) => {
      console.error("Erro ao iniciar captura de tela:", err);
      alert("Não foi possível iniciar a gravação. Verifique as permissões do navegador.");
      isRecording = false;
      atualizarTextoBotaoGravacao();
      updateStatusPanel(lastHandState);
    });
  }

  function pararGravacaoTela() {
    if (mediaRecorder && mediaRecorder.state !== "inactive") {
      mediaRecorder.stop();
    }
    isRecording = false;
    atualizarTextoBotaoGravacao();
    updateStatusPanel(lastHandState);
  }

  if (recordBtn) {
    recordBtn.addEventListener("click", () => {
      if (!isRecording) {
        iniciarGravacaoTela();
      } else {
        pararGravacaoTela();
      }
    });
  }

  // --------------------------------------------------
  // 5. FUNÇÕES GEOMÉTRICAS E MOVIMENTAÇÃO
  // --------------------------------------------------
  function dist(xObj, yObj, xHand, yHand) {
    const dx = xObj - xHand;
    const dy = yObj - yHand;
    return Math.sqrt(dx * dx + dy * dy);
  }

  function moveNotesTo(x, y) {
    if (!notesPanel) return;
    notesPanel.style.left = (x * 100) + "%";
    notesPanel.style.top = (y * 100) + "%";
  }

  function moveMiniTo(x, y) {
    if (!miniBrowser) return;
    miniBrowser.style.left = (x * 100) + "%";
    miniBrowser.style.top = (y * 100) + "%";
  }

  function resizeMiniWithHand(xHand, yHand) {
    if (!container || !miniBrowser) return;

    const rect = container.getBoundingClientRect();
    const miniRect = miniBrowser.getBoundingClientRect();

    const handXpx = rect.left + xHand * rect.width;
    const handYpx = rect.top + yHand * rect.height;

    let newWidth = handXpx - miniRect.left;
    let newHeight = handYpx - miniRect.top;

    const minWidth = 240;
    const minHeight = 160;
    const maxWidth = rect.width * 0.9;
    const maxHeight = rect.height * 0.8;

    newWidth = Math.max(minWidth, Math.min(maxWidth, newWidth));
    newHeight = Math.max(minHeight, Math.min(maxHeight, newHeight));

    miniBrowser.style.width = newWidth + "px";
    miniBrowser.style.height = newHeight + "px";
  }

  // --------------------------------------------------
  // 6. MINI NAVEGADOR / IMAGENS
  // --------------------------------------------------
  function ehImagem(url) {
    return /\.(png|jpe?g|gif|webp|svg)$/i.test(url.split("?")[0]);
  }

  function normalizarUrlEntrada(raw) {
    let url = raw.trim();
    if (!url) return null;

    // YouTube: força modo embed
    if (url.includes("youtube.com") &&
        !url.includes("watch") &&
        !url.includes("embed") &&
        !url.includes("youtu.be")) {
      alert("Cole o link completo de um vídeo do YouTube (ex: https://www.youtube.com/watch?v=...).");
      return null;
    }

    if (url.includes("youtube.com/watch")) {
      try {
        const urlObj = new URL(url);
        const v = urlObj.searchParams.get("v");
        if (v) {
          return "https://www.youtube.com/embed/" + v;
        }
      } catch (e) {
        console.warn("URL inválida para YouTube:", e);
      }
    }

    if (url.includes("youtu.be/")) {
      const parts = url.split("/");
      const last = parts[parts.length - 1].split("?")[0];
      if (last) {
        return "https://www.youtube.com/embed/" + last;
      }
    }

    if (!url.startsWith("http://") && !url.startsWith("https://")) {
      url = "https://" + url;
    }

    return url;
  }

  function setMiniBrowserUrl(raw) {
    if (!miniBrowserFrame || !miniImageView) return;

    const url = normalizarUrlEntrada(raw);
    if (!url) return;

    if (ehImagem(url)) {
      miniImageView.style.display = "block";
      miniBrowserFrame.style.display = "none";
      miniImageView.src = url;
    } else {
      miniImageView.style.display = "none";
      miniBrowserFrame.style.display = "block";
      miniBrowserFrame.src = url;
    }
  }

  if (miniBrowserGo && miniBrowserUrl) {
    miniBrowserGo.addEventListener("click", () => {
      setMiniBrowserUrl(miniBrowserUrl.value);
    });

    miniBrowserUrl.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        setMiniBrowserUrl(miniBrowserUrl.value);
      }
    });
  }

  // --------------------------------------------------
  // 7. PAINEL DE STATUS
  // --------------------------------------------------
  function updateStatusPanel(handStateForPanel) {
    if (!statusHand || !statusObject || !statusRec) return;

    let textoMao;
    if (handStateForPanel === "open") {
      textoMao = "ABERTA";
    } else if (handStateForPanel === "closed") {
      textoMao = "FECHADA";
    } else if (handStateForPanel === "unknown") {
      textoMao = "DESCONHECIDA";
    } else {
      textoMao = "SEM MÃO";
    }

    let textoObj;
    if (grabbedObject === "notes") {
      textoObj = "TELEPROMPTER";
    } else if (grabbedObject === "miniMove") {
      textoObj = "MINI NAVEGADOR (MOVER)";
    } else if (grabbedObject === "miniResize") {
      textoObj = "MINI NAVEGADOR (REDIMENSIONAR)";
    } else {
      textoObj = "NENHUM";
    }

    const textoRec = isRecording ? "GRAVANDO" : "PARADA";

    statusHand.textContent = textoMao;
    statusObject.textContent = textoObj;
    statusRec.textContent = textoRec;
  }

  // Atualiza status inicial
  updateStatusPanel("nohand");

  // --------------------------------------------------
  // 8. LÓGICA DA MÃO (ABERTA/FECHADA)
  // --------------------------------------------------
  function isFingerExtended(hand, tipIndex, pipIndex) {
    return hand[tipIndex].y < hand[pipIndex].y - 0.02;
  }

  function getHandState(hand) {
    let extended = 0;
    if (isFingerExtended(hand, 8, 6)) extended++;   // Indicador
    if (isFingerExtended(hand, 12, 10)) extended++; // Médio
    if (isFingerExtended(hand, 16, 14)) extended++; // Anelar
    if (isFingerExtended(hand, 20, 18)) extended++; // Mínimo

    if (extended >= 3) return "open";
    if (extended <= 1) return "closed";
    return "unknown";
  }

  // --------------------------------------------------
  // 9. MEDIAPIPE HANDS
  // --------------------------------------------------
  let hands = null;
  let camera = null;

  function onResults(results) {
    if (!handCursor || !container || !notesPanel || !miniBrowser || !miniResizeHandle) {
      return;
    }

    if (!results.multiHandLandmarks || results.multiHandLandmarks.length === 0) {
      handCursor.style.display = "none";
      grabbedObject = null;
      updateStatusPanel("nohand");

      notesPanel.classList.remove("hoverTarget", "grabbedTarget");
      miniBrowser.classList.remove("hoverTarget", "grabbedTarget");
      miniResizeHandle.classList.remove("hoverTarget", "grabbedTarget");
      return;
    }

    handCursor.style.display = "block";

    const hand = results.multiHandLandmarks[0];
    const tip = hand[8]; // ponta do indicador

    // Espelha horizontalmente para combinar com a câmera
    const xHand = 1 - tip.x;
    const yHand = tip.y;

    lastXHand = xHand;
    lastYHand = yHand;

    handCursor.style.left = (xHand * 100) + "%";
    handCursor.style.top = (yHand * 100) + "%";

    const handState = getHandState(hand);

    const rect = container.getBoundingClientRect();

    // Centro do painel de notas
    const notesRect = notesPanel.getBoundingClientRect();
    const xNotes = (notesRect.left + notesRect.width / 2 - rect.left) / rect.width;
    const yNotes = (notesRect.top + notesRect.height / 2 - rect.top) / rect.height;

    // Centro do mini navegador
    const miniRect = miniBrowser.getBoundingClientRect();
    const xMini = (miniRect.left + miniRect.width / 2 - rect.left) / rect.width;
    const yMini = (miniRect.top + miniRect.height / 2 - rect.top) / rect.height;

    // Centro do handle de resize
    const resizeRect = miniResizeHandle.getBoundingClientRect();
    const xResize = (resizeRect.left + resizeRect.width / 2 - rect.left) / rect.width;
    const yResize = (resizeRect.top + resizeRect.height / 2 - rect.top) / rect.height;

    const dNotes = dist(xNotes, yNotes, xHand, yHand);
    const dMini = dist(xMini, yMini, xHand, yHand);
    const dResize = dist(xResize, yResize, xHand, yHand);

    const hoverRadius = 0.22;
    const grabRadius = 0.18;

    const nearNotes = dNotes < hoverRadius;
    const nearMini = dMini < hoverRadius;
    const nearResize = dResize < hoverRadius;

    notesPanel.classList.toggle("hoverTarget", nearNotes && grabbedObject !== "notes");
    miniBrowser.classList.toggle("hoverTarget", nearMini && grabbedObject !== "miniMove");
    miniResizeHandle.classList.toggle("hoverTarget", nearResize && grabbedObject !== "miniResize");

    notesPanel.classList.toggle("grabbedTarget", grabbedObject === "notes");
    miniBrowser.classList.toggle("grabbedTarget", grabbedObject === "miniMove" || grabbedObject === "miniResize");
    miniResizeHandle.classList.toggle("grabbedTarget", grabbedObject === "miniResize");

    // Transição: mão abriu -> fechou (pegar objeto)
    if (handState === "closed" && lastHandState === "open") {
      let candidate = null;

      if (dNotes < grabRadius) {
        candidate = { name: "notes", d: dNotes };
      }
      if (dMini < grabRadius) {
        if (!candidate || dMini < candidate.d) {
          candidate = { name: "miniMove", d: dMini };
        }
      }
      if (dResize < grabRadius) {
        if (!candidate || dResize < candidate.d) {
          candidate = { name: "miniResize", d: dResize };
        }
      }

      if (candidate) {
        grabbedObject = candidate.name;
      }
    }

    // Enquanto estiver fechado e segurando algo, mover/redimensionar
    if (handState === "closed" && grabbedObject) {
      if (grabbedObject === "notes") {
        moveNotesTo(xHand, yHand);
      } else if (grabbedObject === "miniMove") {
        moveMiniTo(xHand, yHand);
      } else if (grabbedObject === "miniResize") {
        resizeMiniWithHand(xHand, yHand);
      }
    }

    // Soltou a mão: liberar objeto
    if (handState === "open" && lastHandState === "closed") {
      grabbedObject = null;
    }

    lastHandState = handState;
    updateStatusPanel(handState);
  }

  function iniciarCamera() {
    if (!videoElement) return;

    if (typeof Hands === "undefined" || typeof Camera === "undefined") {
      console.error("Bibliotecas do MediaPipe não foram carregadas. Verifique os scripts de Hands e Camera.");
      return;
    }

    hands = new Hands({
      locateFile: function (file) {
        return "https://cdn.jsdelivr.net/npm/@mediapipe/hands/" + file;
      }
    });

    hands.setOptions({
      maxNumHands: 1,
      modelComplexity: 1,
      minDetectionConfidence: 0.7,
      minTrackingConfidence: 0.7
    });

    hands.onResults(onResults);

    camera = new Camera(videoElement, {
      onFrame: async () => {
        await hands.send({ image: videoElement });
      },
      width: 800,
      height: 450
    });

    camera.start().then(() => {
      console.log("Câmera iniciada com sucesso.");
    }).catch((err) => {
      console.error("Erro ao iniciar câmera:", err);
    });
  }

  iniciarCamera();
});
