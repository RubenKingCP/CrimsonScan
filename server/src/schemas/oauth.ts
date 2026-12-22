import * as z from "zod";


export const googleTokenResponseSchema = z.object({id_token: z.string()});