const express = require("express");

const app = express();
const PORT = process.env.PORT || 6005;

function isAllowedImageHost(hostname) {
  return (
    hostname === "static.inaturalist.org" ||
    hostname === "www.inaturalist.org" ||
    hostname.endsWith(".inaturalist.org") ||
    hostname === "inaturalist-open-data.s3.amazonaws.com" ||
    /^inaturalist-open-data\.s3[.-]/.test(hostname)
  );
}

app.get("/plant-image", async function (req, res) {
  try {
    const raw = req.query.url;
    if (!raw || typeof raw !== "string") {
      res.status(400).send("missing url");
      return;
    }

    let parsed;
    try {
      parsed = new URL(raw);
    } catch (_) {
      res.status(400).send("bad url");
      return;
    }

    if (parsed.protocol !== "https:" || !isAllowedImageHost(parsed.hostname)) {
      res.status(403).send("host not allowed");
      return;
    }

    const upstream = await fetch(parsed.toString(), {
      headers: { Accept: "image/*,*/*" },
    });
    if (!upstream.ok) {
      res.status(upstream.status).send("upstream error");
      return;
    }

    const contentType = upstream.headers.get("content-type") || "image/jpeg";
    const buf = Buffer.from(await upstream.arrayBuffer());
    res.set("Content-Type", contentType);
    res.set("Cache-Control", "public, max-age=86400");
    res.set("Access-Control-Allow-Origin", "*");
    res.send(buf);
  } catch (err) {
    console.warn(err);
    res.status(500).send("proxy failed");
  }
});

app.use(express.static("public"));

app.listen(PORT, () => {
  console.log(`http://localhost:${PORT}`);
});
