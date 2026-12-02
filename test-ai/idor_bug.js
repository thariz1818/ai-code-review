const express = require("express");
const app = express();

app.get("/users/:id/profile", async (req, res) => {
    const user = await db.users.findById(req.params.id);

    if (!user) {
        return res.status(404).json({ error: "User not found" });
    }

    res.json(user);
});

app.listen(3000);
