import { describe, expect, it } from "vitest";
import { appAccessRedirect } from "./access";

describe("appAccessRedirect", () => {
  it("sends signed-out visitors to the login page", () => {
    expect(appAccessRedirect({ signedIn: false, hasHousehold: false })).toBe("/login");
    expect(appAccessRedirect({ signedIn: false, hasHousehold: true })).toBe("/login");
  });

  it("sends signed-in users without a household to onboarding", () => {
    expect(appAccessRedirect({ signedIn: true, hasHousehold: false })).toBe("/onboarding");
  });

  it("lets signed-in users with a household through", () => {
    expect(appAccessRedirect({ signedIn: true, hasHousehold: true })).toBeNull();
  });
});
