const express = require('express');
const path = require('path');
const cors = require('cors');
const bodyParser = require('body-parser');
// const router = require('./router/router'); // import your router
const app = express();
const PORT = 8000;

// Middleware - must be set up BEFORE routes
app.use(cors());
app.use(bodyParser.json());

app.use('/', express.static(path.join(__dirname, "public")));
app.use(express.static(path.join(__dirname, "script")));
app.use('/', require(path.join(__dirname, "router/router.js")))

// Mount your router
// app.use('/api', router);

app.listen(PORT, () => console.log(`Server is running on http://localhost:${PORT}`));

