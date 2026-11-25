export type SignupInput = {
    readonly name: string;
    readonly password: string;
    readonly email: string;
}

export type LoginInput = {
    readonly email: string;
    readonly password: string;
}