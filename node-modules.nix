{
  lib,
  stdenvNoCC,
  bun,
  src,
  version,
}:

stdenvNoCC.mkDerivation {
  pname = "maych-in-node-modules";
  inherit version;
  # Dependencies must not inherit local build/content caches from the site.
  # Only the manifest and lockfile are inputs to this fixed-output install.
  src = lib.cleanSourceWith {
    inherit src;
    filter =
      path: _type:
      builtins.elem (baseNameOf path) [
        "package.json"
        "bun.lock"
      ];
  };

  nativeBuildInputs = [ bun ];

  impureEnvVars = lib.fetchers.proxyImpureEnvVars ++ [
    "GIT_PROXY_COMMAND"
    "SOCKS_SERVER"
  ];

  dontConfigure = true;
  dontFixup = true;

  buildPhase = ''
    runHook preBuild

    export HOME=$(mktemp -d)
    export BUN_INSTALL_CACHE_DIR=$(mktemp -d)

    bun install \
      --frozen-lockfile \
      --no-progress \
      --linker=hoisted

    runHook postBuild
  '';

  installPhase = ''
    runHook preInstall
    cp -R ./node_modules $out
    runHook postInstall
  '';

  outputHash = "sha256-v4z+yggBzmIV02JWaYajE6T4nWHnXGEjQ4CMx1N+TbM=";
  outputHashAlgo = "sha256";
  outputHashMode = "recursive";
}
