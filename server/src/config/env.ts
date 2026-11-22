// Get server port
function getPort(value: string | undefined, defaultPort=4000): number {
    if(!value) return defaultPort;

    const port = Number(value);
    if(!Number.isInteger(port) || port < 1 || port > 65535) {
        throw new Error(`Invalid port: "${value}". Must be an integer between 1 and 65535.`);  
    }

    return port;
};


// Get client url
function getClientUrl(value: string | undefined): string {
    if(!value) 
        throw new Error(`Client url is missing in server/.env`);

    return value;
    
};

// Get mongodb uri
function getMongodbUri(value: string | undefined) : string {
    if(!value)
        throw new Error(`Database url is missing in server/.env`)

    return value;
};


// Get session secret
function getSessionSecret(value: string | undefined) : string {
    if(!value)
        throw new Error(`Session secret must not be empty in server/.env.`)
    return value;
};

// Get cookie name
function getCookieName(value: string | undefined) : string {
    if(!value) {
        throw new Error(`Cookie name bust not be empty in server/.env.`)
    }

    return value;
};

// Get github client id
function getGithubClientId(value: string | undefined) : string {
    if(!value) {
        throw new Error(`Github client id must not be empty in server/.env.`)
    }  

    return value;
};

// Get github client secret
function getGithubClientSecret(value: string | undefined) : string {
    if(!value) {
        throw new Error(`Github client secret must not be empty in server/.env.`)
    }

    return value;
};

// Get redirect from server url
function getGithubRedirectUri() : string {
    const serverUrl = getClientUrl(process.env.SERVER_URL);
    return `${serverUrl}/auth/github/callback`;
};

// Get resend api key
function getResendApiKey(value: string | undefined) : string {
    if(!value) {
        throw new Error(`Resend api key must not be empty in server/.env.`)
    }

    return value;
};

// Get mail from
function getMailFrom(value: string | undefined) : string {
    if(!value) {
        throw new Error(`Mail from must not be empty in server/.env.`)
    }

    return value;
};

// Get nuclei path
function getNucleiPath(value: string | undefined) : string {
    if(!value) {
        throw new Error(`Nuclei path must not be empty in server/.env.`)
    }
    return value;
};

export const env = {
    SERVER_PORT: getPort(process.env.SERVER_PORT),
    CLIENT_URL: getClientUrl(process.env.CLIENT_URL),
    SERVER_URL: getClientUrl(process.env.SERVER_URL),
    MONGODB_URI: getMongodbUri(process.env.MONGODB_URI),
    SESSION_SECRET: getSessionSecret(process.env.SESSION_SECRET),
    COOKIE_NAME: getCookieName(process.env.COOKIE_NAME),
    GITHUB_CLIENT_ID: getGithubClientId(process.env.GITHUB_CLIENT_ID),
    GITHUB_CLIENT_SECRET: getGithubClientSecret(process.env.GITHUB_CLIENT_SECRET),
    GITHUB_REDIRECT_URI: getGithubRedirectUri(),
    RESEND_API_KEY: getResendApiKey(process.env.RESEND_API_KEY),
    MAIL_FROM: getMailFrom(process.env.MAIL_FROM),
    NUCLEI_PATH: getNucleiPath(process.env.NUCLEI_PATH),
};
  