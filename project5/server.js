const express = require("express");

const app = express();
const PORT = process.env.PORT || 6005;

app.use(express.static("public"));

app.listen(PORT, () => {
  console.log(`http://localhost:${PORT}`);
});
