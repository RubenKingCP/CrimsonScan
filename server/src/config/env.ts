
function getPort(value: string | undefined, defaultPort=4000): number {
    if(!value) return defaultPort;

    const port = Number(value);
    if(!Number.isInteger(port) || port < 1 || port > 65535) {
        throw new Error(`Invalid port: "${value}". Must be an integer between 1 and 65535.`);  
    }

    return port;
}


function getClientUrl(value: string | undefined): string {
    if(!value) 
        throw new Error(`Client url is missing in server/.env`);

    return value;
    
}

function getMongodbUri(value: string | undefined) : string {
    if(!value)
        throw new Error(`Database url is missing in server/.env`)

    return value;
}

function getSessionSecret(value: string | undefined) : string {
    if(!value)
        throw new Error(`Session secret must not be empty in server/.env.`)
    return value;
}

function getCookieName(value: string | undefined) : string {
    if(!value) {
        throw new Error(`Cookie name bust not be empty in server/.env.`)
    }

    return value;
}
export const env = {
    SERVER_PORT: getPort(process.env.SERVER_PORT),
    CLIENT_URL: getClientUrl(process.env.CLIENT_URL),
    MONGODB_URI: getMongodbUri(process.env.MONGODB_URI),
    SESSION_SECRET: getSessionSecret(process.env.SESSION_SECRET),
    COOKIE_NAME: getCookieName(process.env.COOKIE_NAME)
}