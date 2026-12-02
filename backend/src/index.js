require('dotenv').config();
const app = require('./app');

const PORT = process.env.PORT || 4000;

app.listen(PORT, () => {
  console.log(`[DormShare Backend] Serwer nasłuchuje na http://localhost:${PORT}`);
});
