import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { api } from "./_generated/api";

const http = httpRouter();

http.route({
    path: "/download",
    method: "POST",
    handler: httpAction(async (ctx, request) => {
        const { url } = await request.json();

        if (!url) {
            return new Response(JSON.stringify({ error: "URL is required" }), {
                status: 400,
                headers: { "Content-Type": "application/json" },
            });
        }

        try {
            const result = await ctx.runAction(api.actions.download.downloadPdf, { url });

            // Если загрузка не удалась (битая ссылка, нет PDF), возвращаем 422
            if (!result.success) {
                return new Response(JSON.stringify(result), {
                    status: 422,
                    headers: { "Content-Type": "application/json" },
                });
            }

            return new Response(JSON.stringify(result), {
                status: 200,
                headers: { "Content-Type": "application/json" },
            });
        } catch (e: any) {
            return new Response(JSON.stringify({ error: e.message }), {
                status: 500,
                headers: { "Content-Type": "application/json" },
            });
        }
    }),
});

export default http;
