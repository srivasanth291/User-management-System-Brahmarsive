import { useEffect, useRef, useState } from "react";
import { authApi, postJson } from "../api/client";
import { AuthContext } from "./useAuth";

function emitAuthChange(authenticated, user = null) {
  window.dispatchEvent(
    new CustomEvent("skillhub-auth-change", { detail: { authenticated, user } }),
  );
}

export function AuthProvider({ children }) {
  const [currentUser, setCurrentUser] = useState(null);
  const [checking, setChecking] = useState(true);
  const currentUserRef = useRef(null);

  useEffect(() => {
    currentUserRef.current = currentUser;
  }, [currentUser]);

  useEffect(() => {
    let active = true;

    async function syncSession(initial = false) {
      try {
        const { user } = await authApi("/api/auth/me");
        if (!active) return;
        const previous = currentUserRef.current;
        const identityChanged =
          !previous ||
          previous.id !== user.id ||
          previous.role !== user.role;
        const dataChanged =
          identityChanged ||
          JSON.stringify(previous) !== JSON.stringify(user);
        if (dataChanged) {
          setCurrentUser(user);
        }
        if (initial || identityChanged) {
          emitAuthChange(true, user);
        }
      } catch {
        if (!active) return;
        const hadUser = Boolean(currentUserRef.current);
        setCurrentUser(null);
        if (hadUser) {
          emitAuthChange(false);
        }
      } finally {
        if (active && initial) {
          setChecking(false);
        }
      }
    }

    syncSession(true);

    const handleFocus = () => {
      if (document.visibilityState === "hidden") return;
      syncSession(false);
    };
    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleFocus);

    const expired = () => {
      const hadUser = Boolean(currentUserRef.current);
      setCurrentUser(null);
      if (hadUser) emitAuthChange(false);
    };
    window.addEventListener("skillhub-session-expired", expired);

    return () => {
      active = false;
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleFocus);
      window.removeEventListener("skillhub-session-expired", expired);
    };
  }, []);

  async function login(email, password) {
    const result = await authApi(
      "/api/auth/login",
      postJson({ email, password }),
    );
    setCurrentUser(result.user);
    emitAuthChange(true, result.user);
    return result.user;
  }

  function logout() {
    setCurrentUser(null);
    emitAuthChange(false);
    authApi("/api/auth/logout", { method: "POST" }).catch(() => {});
  }

  return (
    <AuthContext.Provider
      value={{ currentUser, setCurrentUser, login, logout, checking }}
    >
      {children}
    </AuthContext.Provider>
  );
}
