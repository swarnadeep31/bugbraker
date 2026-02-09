import * as vscode from "vscode";
import fetch from "node-fetch";

export function activate(context: vscode.ExtensionContext) {
  const provider = new BugBreakViewProvider(context);

  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider("bugbreakView", provider),
  );
}

class BugBreakViewProvider implements vscode.WebviewViewProvider {
  constructor(private context: vscode.ExtensionContext) {}

  async resolveWebviewView(webviewView: vscode.WebviewView) {
    webviewView.webview.options = {
      enableScripts: true,
    };

    webviewView.webview.html = this.getHtml();

    const config = vscode.workspace.getConfiguration("bugbraker");
    const apiKey = config.get<string>("pexelsApiKey");

    if (!apiKey) {
      webviewView.webview.postMessage({
        type: "error",
        message: "Set bugbraker.pexelsApiKey in settings",
      });
      return;
    }

    let page = 1;

    const loadVideos = async (pageNumber: number) => {
      try {
        const codingQueries = [
          "coding",
          "programming",
          "software developer",
          "javascript",
          "web development",
          "developer workspace",
        ];

        const randomQuery =
          codingQueries[Math.floor(Math.random() * codingQueries.length)];

        const response = await fetch(
          `https://api.pexels.com/videos/search?query=${encodeURIComponent(randomQuery)}&per_page=6&page=${pageNumber}`,
          {
            headers: { Authorization: apiKey },
          },
        );

        const data: any = await response.json();

        const videos = data.videos.map((v: any) => {
          const file =
            v.video_files.find((f: any) => f.quality === "hd") ||
            v.video_files[0];

          return { url: file.link };
        });

        webviewView.webview.postMessage({
          type: "videos",
          videos,
        });
      } catch (err) {
        webviewView.webview.postMessage({
          type: "error",
          message: "Failed to load videos",
        });
      }
    };

    await loadVideos(page);

    webviewView.webview.onDidReceiveMessage(async (message) => {
      if (message.type === "loadMore") {
        page++;
        await loadVideos(page);
      }
    });
  }

  private getHtml(): string {
    return `
    <!DOCTYPE html>
    <html>
    <head>
      <style>
        body {
          margin: 0;
          background: black;
          overflow-y: scroll;
          scroll-snap-type: y mandatory;
          font-family: sans-serif;
        }

        .reel {
          height: 100vh;
          scroll-snap-align: start;
          display: flex;
          justify-content: center;
          align-items: center;
          position: relative;
          background: black;
        }

        video {
          max-height: 100%;
          max-width: 100%;
          object-fit: contain;
        }

        .overlay {
          position: absolute;
          bottom: 30px;
          left: 20px;
          color: white;
          font-size: 14px;
          text-shadow: 0 0 15px black;
        }

        .sound-btn {
          position: absolute;
          top: 20px;
          right: 20px;
          background: rgba(0,0,0,0.6);
          border: none;
          color: white;
          padding: 10px;
          border-radius: 50%;
          cursor: pointer;
          font-size: 16px;
        }

        .error {
          color: red;
          padding: 20px;
        }
      </style>
    </head>
    <body>
      <div id="feed"></div>
      <div id="error" class="error"></div>

      <script>
        const vscode = acquireVsCodeApi();
        const feed = document.getElementById("feed");
        const errorDiv = document.getElementById("error");

        let globalSoundEnabled = false;

        function createReel(src) {
          const div = document.createElement("div");
          div.className = "reel";

          div.innerHTML = \`
            <video src="\${src}" autoplay muted loop playsinline></video>
            <button class="sound-btn">🔇</button>
            <div class="overlay">🔥 BugBreak</div>
          \`;

          const video = div.querySelector("video");
          const soundBtn = div.querySelector(".sound-btn");

          soundBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            globalSoundEnabled = !globalSoundEnabled;
            updateAllVideosSound();
          });

          feed.appendChild(div);
          observer.observe(div);
        }

        function updateAllVideosSound() {
          document.querySelectorAll("video").forEach(video => {
            video.muted = !globalSoundEnabled;
          });

          document.querySelectorAll(".sound-btn").forEach(btn => {
            btn.textContent = globalSoundEnabled ? "🔊" : "🔇";
          });
        }

        const observer = new IntersectionObserver((entries) => {
          entries.forEach(entry => {
            const video = entry.target.querySelector("video");
            if (!video) return;

            if (entry.isIntersecting) {
              video.play();
            } else {
              video.pause();
            }
          });
        }, { threshold: 0.7 });

        window.addEventListener("message", event => {
          const message = event.data;

          if (message.type === "videos") {
            message.videos.forEach(v => createReel(v.url));
          }

          if (message.type === "error") {
            errorDiv.textContent = message.message;
          }
        });

        window.addEventListener("scroll", () => {
          if (window.innerHeight + window.scrollY >= document.body.offsetHeight - 400) {
            vscode.postMessage({ type: "loadMore" });
          }
        });
      </script>
    </body>
    </html>
    `;
  }
}

export function deactivate() {}
