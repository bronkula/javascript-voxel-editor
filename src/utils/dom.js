export function createSvgIcon(className, viewBox = "0 0 16 16") {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", viewBox);
  svg.setAttribute("aria-hidden", "true");
  svg.classList.add(className);
  return svg;
}

export function appendSvgPath(svg, d, attributes = {}) {
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", d);
  path.setAttribute("fill", "currentColor");

  for (const [name, value] of Object.entries(attributes)) {
    path.setAttribute(name, String(value));
  }

  svg.appendChild(path);
  return path;
}

export function appendSvgText(svg, textContent, attributes = {}) {
  const text = document.createElementNS("http://www.w3.org/2000/svg", "text");
  text.textContent = textContent;

  for (const [name, value] of Object.entries(attributes)) {
    text.setAttribute(name, String(value));
  }

  svg.appendChild(text);
  return text;
}

export function createPathIcon(
  className,
  d,
  viewBox = "0 0 16 16",
  pathAttributes = {},
) {
  const svg = createSvgIcon(className, viewBox);
  appendSvgPath(svg, d, pathAttributes);
  return svg;
}

export function createTextIcon(
  className,
  textContent,
  viewBox = "0 0 16 16",
  textAttributes = {},
) {
  const svg = createSvgIcon(className, viewBox);
  appendSvgText(svg, textContent, textAttributes);
  return svg;
}
