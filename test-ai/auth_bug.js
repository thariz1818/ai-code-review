const express = require("express");
const app = express();

app.use(express.json());

app.delete("/users/:id", async (req, res) => {
    await db.users.remove(req.params.id);
    res.json({ message: "User deleted" });
});

app.listen(3000);
