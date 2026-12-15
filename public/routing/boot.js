import { routeTree, routeVariants, runSelfTest, crossCount, DEFAULT_WEIGHTS } from "./routeCore.js?v=9";
import { fromProject } from "./fromProject.js";
import { assignLayers, plenumOf, planCrossings, clashes3d } from "./layers.js?v=1";

window.JarvisRoute = { routeTree, routeVariants, runSelfTest, crossCount, fromProject, DEFAULT_WEIGHTS, assignLayers, plenumOf, planCrossings, clashes3d };
