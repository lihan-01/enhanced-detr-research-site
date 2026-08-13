const results = {
  coco: {
    labels: ["AP", "AP50", "AP75", "APS", "APM", "APL"],
    baseline: [42.1, 62.1, 43.8, 20.6, 45.4, 61.1],
    proposed: [46.3, 69.6, 48.8, 26.4, 51.4, 67.2],
    summary: "完整模型在COCO上达到 <strong>46.3 AP</strong>，相对基线提升4.2点；小目标指标AP<sub>S</sub>提升5.8点。"
  },
  kitti: {
    labels: ["AP", "AP50", "AP75", "APS", "APM", "APL"],
    baseline: [60.1, 81.7, 64.8, 37.9, 61.8, 72.3],
    proposed: [66.9, 88.4, 73.1, 47.2, 68.4, 78.1],
    summary: "在统一的COCO-style协议下，完整模型在KITTI达到 <strong>66.9 AP</strong>，相对基线提升6.8点；AP<sub>S</sub>提升9.3点。"
  }
};

const ablation = [
  { name: "Baseline DETR", AP: 42.1, APS: 20.6 },
  { name: "MSFE only", AP: 44.7, APS: 23.4 },
  { name: "FFCM only", AP: 43.5, APS: 22.0 },
  { name: "DMHA only", AP: 43.1, APS: 21.6 },
  { name: "MSFE + FFCM", AP: 45.5, APS: 25.2 },
  { name: "MSFE + DMHA", AP: 45.2, APS: 24.7 },
  { name: "FFCM + DMHA", AP: 44.3, APS: 22.9 },
  { name: "Full model", AP: 46.3, APS: 26.4 }
];

const tradeoff = [
  { name: "Baseline", params: 41.525, AP: 42.1 },
  { name: "MSFE", params: 45.454, AP: 44.7 },
  { name: "DMHA", params: 41.507, AP: 43.1 },
  { name: "FFCM", params: 155.015, AP: 43.5 },
  { name: "Full model", params: 158.927, AP: 46.3, full: true }
];

const scenes = {
  street: { baseline: "assets/street_baseline.jpg", proposed: "assets/street_proposed.jpg", caption: "<strong>城市街道：</strong>改进模型对远处车辆与右侧行人给出额外检测，并提高主要车辆的置信度。" },
  urban: { baseline: "assets/urban_intersection_baseline.jpg", proposed: "assets/urban_intersection_proposed.jpg", caption: "<strong>拥挤路口：</strong>在行人相互遮挡、目标尺度差异明显时，改进模型返回更多有效检测。" },
  uav: { baseline: "assets/uav_tiny_baseline.jpg", proposed: "assets/uav_tiny_proposed.jpg", caption: "<strong>俯视小目标：</strong>改进模型对远处车辆与行人表现出更充分的响应；该示例仅作定性观察。" },
  field: { baseline: "assets/field_small_object_baseline.jpg", proposed: "assets/field_small_object_proposed.jpg", caption: "<strong>远距离目标：</strong>改进模型除前景行人外，还检测到多个远处行人与小型动物。" }
};

const modules = {
  input: ["00", "图像输入 · Complex scenes", "输入经过尺度调整与标准化后进入主干网络。研究关注尺度变化、背景杂乱和局部遮挡条件下的目标检测。", [["FORMAT","RGB"],["RESIZE","multi-scale"],["FOCUS","complex scenes"]]],
  backbone: ["01", "ResNet-50 · Hierarchical features", "主干网络输出C2、C3、C4和C5四级特征，为多尺度增强模块保留浅层细节与高层语义。", [["OUTPUT","C2–C5"],["STAGES","4"],["INIT","ImageNet"]]],
  msfe: ["02", "MSFE · Multi-Scale Feature Enhancement", "对四级ResNet特征分别施加CBAM，再通过四层BiFPN进行双向加权融合，补足原始DETR对浅层空间细节利用不足的问题。", [["INPUT","C2–C5"],["OUTPUT","P5 fused"],["FOCUS","Small objects"]]],
  encoder: ["03", "Transformer Encoder · DMHA + FFCM", "六层编码器以DMHA抑制共享背景响应，并用FFCM替代标准FFN，在规则二维特征网格上结合空间卷积与频率交互。", [["LAYERS","6"],["ATTN","DMHA"],["FFN","FFCM"]]],
  decoder: ["04", "Transformer Decoder · Query decoding", "解码器自注意力和交叉注意力使用DMHA；标准线性FFN被保留，因为对象查询不对应规则的二维空间网格。", [["LAYERS","6"],["QUERIES","100"],["FFN","Standard"]]],
  head: ["05", "Prediction Head · Set prediction", "分类头与边界框回归头生成集合预测，并通过匈牙利匹配进行端到端训练，无需锚框和非极大值抑制。", [["CLASS","logits"],["BOX","cxcywh"],["MATCH","Hungarian"]]]
};

function renderMetricChart(dataset = "coco") {
  const chart = document.querySelector("#metric-chart");
  const data = results[dataset];
  const ceiling = 100;
  chart.innerHTML = data.labels.map((label, index) => `
    <div class="metric-group">
      <div class="bar-pair">
        <div class="metric-bar baseline" style="height:${data.baseline[index] / ceiling * 100}%"><b>${data.baseline[index]}</b></div>
        <div class="metric-bar proposed" style="height:${data.proposed[index] / ceiling * 100}%"><b>${data.proposed[index]}</b></div>
      </div>
      <span class="metric-name">${label.replace("S","<sub>S</sub>").replace("M","<sub>M</sub>").replace("L","<sub>L</sub>")}</span>
    </div>`).join("");
  document.querySelector("#result-summary").innerHTML = data.summary;
}

function renderAblation(metric = "AP") {
  const chart = document.querySelector("#ablation-chart");
  const values = ablation.map(item => item[metric]);
  const min = Math.min(...values) - 1;
  const max = Math.max(...values);
  chart.innerHTML = ablation.map((item, index) => {
    const width = 18 + ((item[metric] - min) / (max - min)) * 82;
    return `<div class="ablation-row ${index === ablation.length - 1 ? "highlight" : ""}"><span title="${item.name}">${item.name}</span><div class="ablation-track"><div class="ablation-fill" style="width:${width}%"></div></div><b>${item[metric].toFixed(1)}</b></div>`;
  }).join("");
}

function renderTradeoff() {
  const plot = document.querySelector("#tradeoff-plot");
  const minAP = 41.5, maxAP = 47;
  plot.innerHTML = tradeoff.map(item => {
    const left = 5 + (item.params / 170) * 90;
    const bottom = 8 + ((item.AP - minAP) / (maxAP - minAP)) * 82;
    return `<div class="plot-point ${item.full ? "full" : ""}" style="left:${left}%;bottom:${bottom}%"><span>${item.name}<br>${item.AP} AP</span></div>`;
  }).join("");
}

document.querySelectorAll(".dataset-tab").forEach(button => button.addEventListener("click", () => {
  document.querySelectorAll(".dataset-tab").forEach(tab => { tab.classList.remove("active"); tab.setAttribute("aria-selected","false"); });
  button.classList.add("active"); button.setAttribute("aria-selected","true"); renderMetricChart(button.dataset.dataset);
}));

document.querySelectorAll(".metric-switch button").forEach(button => button.addEventListener("click", () => {
  document.querySelectorAll(".metric-switch button").forEach(item => item.classList.remove("active"));
  button.classList.add("active"); renderAblation(button.dataset.metric);
}));

document.querySelectorAll(".arch-node").forEach(button => button.addEventListener("click", () => {
  document.querySelectorAll(".arch-node").forEach(node => node.classList.remove("active")); button.classList.add("active");
  const [number, title, description, specs] = modules[button.dataset.module];
  const detail = document.querySelector("#module-detail");
  detail.querySelector(".detail-label span").textContent = number;
  detail.querySelector("h3").textContent = title;
  detail.querySelector("p").textContent = description;
  detail.querySelector(".detail-specs").innerHTML = specs.map(([key,value]) => `<span><b>${key}</b>${value}</span>`).join("");
}));

const range = document.querySelector("#comparison-range");
function updateComparison(value) {
  document.querySelector("#proposed-layer").style.width = `${value}%`;
  document.querySelector("#comparison-divider").style.left = `${value}%`;
}
range.addEventListener("input", event => updateComparison(event.target.value));

document.querySelectorAll(".scene-button").forEach(button => button.addEventListener("click", () => {
  document.querySelectorAll(".scene-button").forEach(item => item.classList.remove("active")); button.classList.add("active");
  const scene = scenes[button.dataset.scene];
  document.querySelector("#baseline-image").src = scene.baseline;
  document.querySelector("#proposed-image").src = scene.proposed;
  document.querySelector("#scene-caption").innerHTML = scene.caption;
  range.value = 50; updateComparison(50);
}));

document.querySelector(".copy-command").addEventListener("click", async event => {
  const button = event.currentTarget;
  try { await navigator.clipboard.writeText(button.dataset.copy); button.textContent = "已复制"; }
  catch { button.textContent = "请手动复制"; }
  setTimeout(() => { button.textContent = "复制命令"; }, 1600);
});

const menuToggle = document.querySelector(".menu-toggle");
const nav = document.querySelector(".main-nav");
menuToggle.addEventListener("click", () => {
  const open = nav.classList.toggle("open"); menuToggle.setAttribute("aria-expanded", String(open));
});
nav.querySelectorAll("a").forEach(link => link.addEventListener("click", () => { nav.classList.remove("open"); menuToggle.setAttribute("aria-expanded","false"); }));

const revealObserver = new IntersectionObserver(entries => entries.forEach(entry => {
  if (entry.isIntersecting) { entry.target.classList.add("visible"); revealObserver.unobserve(entry.target); }
}), { threshold: .12 });
document.querySelectorAll(".reveal").forEach(element => revealObserver.observe(element));

const sections = [...document.querySelectorAll("main section[id]")];
const navLinks = [...document.querySelectorAll(".main-nav a")];
const sectionObserver = new IntersectionObserver(entries => entries.forEach(entry => {
  if (!entry.isIntersecting) return;
  navLinks.forEach(link => link.classList.toggle("active", link.getAttribute("href") === `#${entry.target.id}`));
}), { rootMargin: "-35% 0px -55%", threshold: 0 });
sections.forEach(section => sectionObserver.observe(section));

renderMetricChart(); renderAblation(); renderTradeoff(); updateComparison(50);
