// SHOELINK · vista previa por producto (WhatsApp, Facebook, etc.)
// Cuando alguien abre https://shoelink.netlify.app/?p=ID, esta función le pone al HTML
// el nombre y la FOTO de ese modelo (og:title / og:image). Para las personas la página
// se ve y funciona igual. La foto sale del archivo images/pID.jpg o, si todavía está
// guardada como texto en Firebase, se entrega por /og/ID.jpg.
const DB = "https://shoelink-a37b3-default-rtdb.firebaseio.com/products/p";
const esc = (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

async function getField(pid, field) {
  try {
    const r = await fetch(DB + pid + "/" + field + ".json");
    if (!r.ok) return null;
    return await r.json();
  } catch (e) { return null; }
}

export default async (request, context) => {
  const url = new URL(request.url);

  // 1) /og/123.jpg -> foto del modelo 123 (cuando está guardada como data:image en Firebase)
  const m = url.pathname.match(/^\/og\/(\d+)\.jpg$/);
  if (m) {
    const img = await getField(m[1], "image");
    if (typeof img === "string" && img.startsWith("data:image")) {
      const comma = img.indexOf(",");
      const mime = img.slice(5, img.indexOf(";"));
      const bin = Uint8Array.from(atob(img.slice(comma + 1)), (c) => c.charCodeAt(0));
      return new Response(bin, { headers: { "content-type": mime, "cache-control": "public, max-age=3600" } });
    }
    if (typeof img === "string" && img) return Response.redirect(new URL("/" + img.replace(/^\//, ""), url.origin).toString(), 302);
    return new Response("not found", { status: 404 });
  }

  // 2) /?p=123 -> mismo index.html, con la vista previa del modelo
  const pid = url.searchParams.get("p");
  if (!pid || !/^\d+$/.test(pid)) return; // sin ?p= sigue todo normal
  const response = await context.next();
  const ct = response.headers.get("content-type") || "";
  if (!ct.includes("text/html")) return response;

  const [name, brand, image] = await Promise.all([getField(pid, "name"), getField(pid, "brand"), getField(pid, "image")]);
  if (!name) return response;
  const title = ((brand ? brand + " " : "") + name).trim();
  let imgUrl = url.origin + "/og-image.jpg";
  if (typeof image === "string" && image) {
    imgUrl = image.startsWith("data:image") ? url.origin + "/og/" + pid + ".jpg" : (/^https?:/.test(image) ? image : url.origin + "/" + image.replace(/^\//, ""));
  }
  const link = url.origin + "/?p=" + pid;
  let html = await response.text();
  const set = (re, val) => { html = html.replace(re, val); };
  set(/<meta property="og:title" content="[^"]*">/, '<meta property="og:title" content="' + esc(title) + ' · SHOELINK">');
  set(/<meta property="og:description" content="[^"]*">/, '<meta property="og:description" content="Mirá las tallas disponibles y pedí por WhatsApp.">');
  set(/<meta property="og:image" content="[^"]*">/, '<meta property="og:image" content="' + esc(imgUrl) + '">');
  set(/<meta property="og:url" content="[^"]*">/, '<meta property="og:url" content="' + esc(link) + '">');
  set(/<title>[^<]*<\/title>/, "<title>" + esc(title) + " · SHOELINK</title>");
  const headers = new Headers(response.headers);
  headers.set("content-type", "text/html; charset=utf-8");
  headers.delete("content-length");
  headers.set("cache-control", "public, max-age=0, must-revalidate");
  return new Response(html, { status: 200, headers });
};

export const config = { path: ["/", "/og/*"] };
