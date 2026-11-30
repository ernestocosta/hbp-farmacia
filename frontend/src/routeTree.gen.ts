import { Route as UsuariosRoute } from "./routes/usuarios";
import { createRootRouteWithContext } from "@tanstack/react-router";
import { Route as rootRoute } from "./routes/__root";
import { Route as LoginRoute } from "./routes/login";
import { Route as IndexRoute } from "./routes/index";
import { Route as UsoRoute } from "./routes/uso";
import { Route as AntibioticosRoute } from "./routes/antibioticos";
import { Route as TirasRoute } from "./routes/tiras";
import { Route as RelatoriosRoute } from "./routes/relatorios";

const routeTree = rootRoute.addChildren([
  LoginRoute,
  IndexRoute,
  UsoRoute,
  AntibioticosRoute,
  TirasRoute,
  RelatoriosRoute,
  UsuariosRoute,
]);

export { routeTree };
