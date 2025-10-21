// calculator.js
document.addEventListener("DOMContentLoaded", () => {
  // Add "Calc" button if not already in toolbar
  const toolbar = document.querySelector(".toolbar") || document.body;
  if (!document.querySelector("#calcBtn")) {
    const calcBtn = document.createElement("button");
    calcBtn.id = "calcBtn";
    calcBtn.textContent = "Calc";
    calcBtn.style.marginLeft = "8px";
    toolbar.appendChild(calcBtn);
  }

  // Function to create calculator
  function createCalculator() {
    if (document.querySelector(".calc-window")) return; // Prevent duplicates

    const calc = document.createElement("div");
    calc.className = "calc-window";
    calc.innerHTML = `
      <div class="calc-header">
        <span>Calculator</span>
        <button class="calc-close">×</button>
      </div>
      <input type="text" class="calc-display" readonly />
      <div class="calc-buttons">
        ${["7","8","9","/","4","5","6","*","1","2","3","-","0",".","=","+","C","←"].map(b =>
          `<button data-key="${b}" class="calc-btn">${b}</button>`
        ).join("")}
      </div>
    `;
    document.body.appendChild(calc);

    // --- Styles inline (AutoCAD-like theme) ---
    Object.assign(calc.style, {
      position: "fixed",
      top: "120px",
      left: "120px",
      background: "#1e1e1e",
      border: "1px solid #00ffff55",
      borderRadius: "8px",
      boxShadow: "0 0 10px #00ffff33",
      padding: "8px",
      width: "240px",
      zIndex: "9999",
      color: "#00ffff",
      fontFamily: "monospace",
      userSelect: "none",
    });

    const header = calc.querySelector(".calc-header");
    Object.assign(header.style, {
      display: "flex",
      justifyContent: "space-between",
      alignItems: "center",
      background: "#2a2a2a",
      padding: "4px 8px",
      cursor: "move",
      color: "#00ffff",
      fontWeight: "bold",
      borderBottom: "1px solid #00ffff33",
    });

    const display = calc.querySelector(".calc-display");
    Object.assign(display.style, {
      width: "100%",
      height: "36px",
      margin: "6px 0",
      background: "#000",
      color: "#00ff9d",
      border: "1px solid #00ffff33",
      borderRadius: "4px",
      fontSize: "18px",
      textAlign: "right",
      paddingRight: "6px",
    });

    const btnGrid = calc.querySelector(".calc-buttons");
    Object.assign(btnGrid.style, {
      display: "grid",
      gridTemplateColumns: "repeat(4, 1fr)",
      gap: "6px",
    });

    calc.querySelectorAll(".calc-btn").forEach(btn => {
      Object.assign(btn.style, {
        padding: "8px",
        background: "#2c2c2c",
        border: "1px solid #00ffff33",
        borderRadius: "4px",
        color: "#00ffff",
        fontSize: "16px",
        cursor: "pointer",
        transition: "0.1s",
      });
      btn.addEventListener("mouseover", () => btn.style.background = "#004040");
      btn.addEventListener("mouseout", () => btn.style.background = "#2c2c2c");
    });

    // --- Button logic ---
    let expr = "";
    const displayEl = calc.querySelector(".calc-display");

    calc.addEventListener("click", e => {
      const key = e.target.dataset.key;
      if (!key) return;
      if (key === "C") expr = "";
      else if (key === "←") expr = expr.slice(0, -1);
      else if (key === "=") {
        try {
          expr = String(eval(expr.replace(/[^-()\d/*+.]/g, "")) || "");
        } catch {
          expr = "Error";
        }
      } else {
        expr += key;
      }
      displayEl.value = expr;
    });

    // --- Draggable window ---
    let isDragging = false, offsetX, offsetY;
    header.addEventListener("mousedown", e => {
      isDragging = true;
      offsetX = e.clientX - calc.getBoundingClientRect().left;
      offsetY = e.clientY - calc.getBoundingClientRect().top;
      calc.style.transition = "none";
    });
    document.addEventListener("mousemove", e => {
      if (!isDragging) return;
      calc.style.left = `${e.clientX - offsetX}px`;
      calc.style.top = `${e.clientY - offsetY}px`;
    });
    document.addEventListener("mouseup", () => (isDragging = false));

    // --- Close button ---
    calc.querySelector(".calc-close").addEventListener("click", () => calc.remove());
  }

  // Launch calculator
  document.getElementById("calcBtn").addEventListener("click", createCalculator);
});
