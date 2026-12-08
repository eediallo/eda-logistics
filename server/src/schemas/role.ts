import { z } from "zod";

export const appRoleInput = z.enum(["pharmacy", "driver", "admin"]);
