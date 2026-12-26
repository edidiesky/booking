import { Router } from "express";
import { propertySearchController } from "./propertysearch.controller";

const router = Router();

router.get("/", propertySearchController.searchProperties);

export default router;