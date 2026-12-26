import { Router } from "express";
import { authenticate } from "../../middleware/auth.middleware";
import { favoriteController } from "./favorite.controller";

const router = Router();

router.get("/",                    authenticate, favoriteController.listFavorites);
router.get("/ids",                 authenticate, favoriteController.listFavoritedIds);
router.put("/:propertyId",         authenticate, favoriteController.addFavorite);
router.delete("/:propertyId",      authenticate, favoriteController.removeFavorite);

export default router;