import { book, type PageDirection, type ReadingPage } from "./book";
import type { ImmersiveReader } from "./xr-reader";
import "./styles.css";

let pageIndex = 0;
let session: XRSession | undefined;
let immersiveReader: ImmersiveReader | undefined;

const bookTitle = document.querySelector<HTMLSpanElement>("#book-title")!;
const pageTitle = document.querySelector<HTMLHeadingElement>("#page-title")!;
const pageBody = document.querySelector<HTMLDivElement>("#page-body")!;
const previous = document.querySelector<HTMLButtonElement>("#previous")!;
const next = document.querySelector<HTMLButtonElement>("#next")!;
const progress = document.querySelector<HTMLOutputElement>("#progress")!;
const vrButton = document.querySelector<HTMLButtonElement>("#vr-button")!;
const vrStatus = document.querySelector<HTMLParagraphElement>("#vr-status")!;

function currentPage(): ReadingPage {
  return { ...book.pages[pageIndex], number: pageIndex + 1, total: book.pages.length };
}

function renderPage() {
  const page = currentPage();
  pageTitle.textContent = page.title;
  pageBody.replaceChildren(...page.paragraphs.map((text) => {
    const paragraph = document.createElement("p");
    paragraph.textContent = text;
    return paragraph;
  }));
  previous.disabled = page.number === 1;
  next.disabled = page.number === page.total;
  progress.textContent = `${page.number} / ${page.total}`;
  immersiveReader?.renderPage(page);
}

function turnPage(direction: PageDirection) {
  const target = pageIndex + direction;
  if (target < 0 || target >= book.pages.length) return;
  pageIndex = target;
  renderPage();
}

function showReady(message = "可进入沉浸式阅读") {
  vrButton.disabled = false;
  vrButton.textContent = "进入 VR";
  vrStatus.textContent = message;
}

async function prepareVR() {
  if (!window.isSecureContext) {
    vrStatus.textContent = "请在头显中通过 HTTPS 打开";
    return;
  }
  const xr = navigator.xr;
  if (!xr) {
    vrStatus.textContent = "当前浏览器仅支持网页阅读";
    return;
  }

  try {
    if (!(await xr.isSessionSupported("immersive-vr"))) {
      vrStatus.textContent = "当前设备仅支持网页阅读";
      return;
    }
    const { createImmersiveReader } = await import("./xr-reader");

    vrButton.addEventListener("click", async () => {
      vrButton.disabled = true;
      if (session) {
        try {
          await session.end();
        } catch (error) {
          console.warn("Could not end the WebXR session", error);
          vrButton.disabled = false;
          vrStatus.textContent = "请用头显的系统菜单退出 VR";
        }
        return;
      }

      vrStatus.textContent = "正在进入 VR…";
      let requestedSession: XRSession | undefined;
      try {
        // The request must run directly from the click, before any other await.
        requestedSession = await xr.requestSession("immersive-vr", {
          optionalFeatures: ["gaze-tracking", "hand-tracking"],
        });
        session = requestedSession;
        requestedSession.addEventListener("end", () => {
          if (session !== requestedSession) return;
          session = undefined;
          showReady();
        }, { once: true });

        immersiveReader ??= createImmersiveReader(book.title, turnPage);
        immersiveReader.renderPage(currentPage());
        await immersiveReader.start(requestedSession);
        if (session !== requestedSession) return;

        vrButton.textContent = "退出 VR";
        vrStatus.textContent = "沉浸式阅读中";
        vrButton.disabled = false;
      } catch (error) {
        if (session === requestedSession) session = undefined;
        await requestedSession?.end().catch(() => undefined);
        console.warn("Could not start the WebXR session", error);
        showReady("VR 启动失败，可重试或继续网页阅读");
      }
    });
    showReady();
  } catch (error) {
    console.warn("Could not initialize WebXR", error);
    vrStatus.textContent = "无法初始化 VR，可继续网页阅读";
  }
}

bookTitle.textContent = book.title;
previous.addEventListener("click", () => turnPage(-1));
next.addEventListener("click", () => turnPage(1));
window.addEventListener("keydown", (event) => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
  event.preventDefault();
  turnPage(event.key === "ArrowLeft" ? -1 : 1);
});

renderPage();
void prepareVR();
