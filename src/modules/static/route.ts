import express, { Router } from "express";
import path from "node:path";

const staticRouter: Router = Router();

// React production build
const frontendPath = path.resolve(process.cwd(), "public");

staticRouter.use(express.static(frontendPath));

// React SPA fallback
staticRouter.get("/{*path}", (req, res, next) => {
  if (req.path.startsWith("/api")) {
    return next();
  }

  res.sendFile(path.join(frontendPath, "index.html"));
});

export default staticRouter;
