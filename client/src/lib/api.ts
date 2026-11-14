// API_URL FROM ENV
export const API_URL =process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";


type Options = { method?: "GET" | "POST" | "PATCH" | "DELETE"; body?: unknown };


// Api function for the method and response contents
export async function api<T = unknown>(path: string, { method = "GET", body }: Options = {}): Promise<T> {

    // Fetch the api url + path
    const res = await fetch(`${API_URL}${path}`, {
        method,
        credentials: "include",
        headers: body ? { "Content-Type": "application/json"} : undefined,
        body: body ? JSON.stringify(body) : undefined
    });

    // Data fecthed
    const data = await res.json().catch(() => ({}));

    // Check to see if status is okay
    if(!res.ok) {
        throw new Error(data.message ?? " Error");
    }
    return data as T;
}