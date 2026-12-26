import { Router } from "express";
import { discoveryController } from "./discovery.controller";

const router = Router();

router.get("/popular", discoveryController.getPopularProperties);
router.get("/new",     discoveryController.getNewProperties);

export default router;