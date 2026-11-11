declare namespace Deno {
  export function serve(
    handler: (req: Request) => Response | Promise<Response>
  ): void;
  export namespace env {
    export function get(key: string): string | undefined;
  }
}

declare module "jsr:@supabase/functions-js/edge-runtime.d.ts" {}

declare module "jsr:@supabase/supabase-js@2" {
  export function createClient(url: string, key: string, options?: any): any;
}

