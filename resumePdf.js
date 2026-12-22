// Use the standalone build so an open tab can still load the PDF engine
// after an unrelated UI release changes the names of the app chunks.
import engineUrl from "jspdf/dist/jspdf.umd.min.js?url";

let loading;
function engine() {
  if (!loading) {
    loading = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = engineUrl;
      script.onload = () => {
        script.remove();
        if (window.jspdf?.jsPDF) resolve(window.jspdf.jsPDF);
        else reject(new Error("PDF engine unavailable"));
      };
      script.onerror = () => {
        script.remove();
        reject(new Error("PDF engine failed to load"));
      };
      document.head.append(script);
    }).catch((error) => {
      loading = undefined;
      throw error;
    });
  }
  return loading;
}

async function font() {
  const response = await fetch("/cv.ttf");
  if (!response.ok) throw new Error("Resume font HTTP " + response.status);
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (
    bytes.length < 12 ||
    new DataView(bytes.buffer).getUint32(0) !== 0x00010000
  )
    throw new Error("Invalid resume font");
  let raw = "";
  for (let i = 0; i < bytes.length; i += 16000)
    raw += String.fromCharCode(...bytes.subarray(i, i + 16000));
  return btoa(raw);
}

export async function resumeDocument() {
  const [JsPDF, data] = await Promise.all([engine(), font()]);
  const pdf = new JsPDF({ unit: "pt", format: "a4" });
  pdf.addFileToVFS("cv.ttf", data);
  pdf.addFont("cv.ttf", "CV", "normal");
  pdf.setFont("CV");
  return pdf;
}
