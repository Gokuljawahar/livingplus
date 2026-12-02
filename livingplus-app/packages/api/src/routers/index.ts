import { protectedProcedure, publicProcedure, router } from "../index";
import { adminRouter } from "./admin";
import { bookingRouter } from "./booking";
import { ownerRouter } from "./owner";
import { publicRouter } from "./public";
import { tenantRouter } from "./tenant";

export const appRouter = router({
  healthCheck: publicProcedure.query(() => {
    return "OK";
  }),
  privateData: protectedProcedure.query(({ ctx }) => {
    return {
      message: "This is private",
      user: ctx.session.user,
    };
  }),
  public: publicRouter,
  booking: bookingRouter,
  tenant: tenantRouter,
  owner: ownerRouter,
  admin: adminRouter,
});
export type AppRouter = typeof appRouter;
