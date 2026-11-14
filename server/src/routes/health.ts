import { Router } from "express";

const healthRouter = Router();

healthRouter.get("/", (req, res) => {
    res.status(200).json({
        "health": "active"
    })
});

export default healthRouter;