import { parseCookie } from 'cookie';
import type { CookieOptions, Request, Response } from 'express';

const COOKIE_NAME = 'nav_session';

export class SessionCookie {
  private readonly options: CookieOptions;

  constructor(secure: boolean) {
    this.options = { httpOnly: true, secure, sameSite: 'lax', path: '/' };
  }

  read(req: Request): string | undefined {
    return parseCookie(req.headers.cookie ?? '')[COOKIE_NAME];
  }

  write(res: Response, token: string, expires: Date): void {
    res.cookie(COOKIE_NAME, token, { ...this.options, expires });
  }

  clear(res: Response): void {
    res.clearCookie(COOKIE_NAME, this.options);
  }
}
