import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import cardsRouter from "./cards";
import pricesRouter from "./prices";
import marketRouter from "./market";
import portfolioRouter from "./portfolio";
import scannerRouter from "./scanner";
import vendorRouter from "./vendor";
import adminRouter from "./admin";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use("/cards", cardsRouter);
router.use("/prices", pricesRouter);
router.use("/market", marketRouter);
router.use("/portfolio", portfolioRouter);
router.use("/scanner", scannerRouter);
router.use("/vendor", vendorRouter);
router.use("/admin", adminRouter);

export default router;
