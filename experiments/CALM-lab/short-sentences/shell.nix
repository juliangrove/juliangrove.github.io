let
  pkgs = import <nixpkgs> { };
in
pkgs.mkShell {
  packages = [
    pkgs.python314
    pkgs.uv
  ];

  LD_LIBRARY_PATH = "${pkgs.stdenv.cc.cc.lib}/lib";

  shellHook = ''
    export UV_PYTHON="${pkgs.python314}/bin/python3.14"
    export UV_PYTHON_DOWNLOADS="never"

    if [ ! -d .venv ]; then
      uv venv .venv --python "$UV_PYTHON"
    fi

    source .venv/bin/activate

    uv pip install \
      --python .venv/bin/python3.14 \
      nltk \
      pandas \
      requests \
      torch \
      quivers[repl,data,diagnostics,formulas] \
      pytest
  '';
}
