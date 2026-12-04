# OrdaX Catálogo

Aplicativo first-party do OrdaX para preparar lotes de imagens localmente antes de catalogar ou publicar.

## Fluxo local

1. Informe o studio ou coleção.
2. Selecione imagens do computador.
3. Ajuste a qualidade WebP e processe o lote.
4. Revise dimensões, tamanho e SHA-256 de cada resultado.
5. Baixe os WebP e exporte o manifesto JSON.

## Lotes grandes via OrdaX MCP

Para pastas locais ou sincronizadas com milhares de imagens, use o worker recuperável:

- `scripts/catalog_batch.py`: conversão WebP, deduplicação por SHA-256, manifesto e checkpoint atômico por arquivo; WebP já existente é preservado byte a byte, sem recompressão.
- `scripts/catalog-mission.ps1`: wrapper de missão longa com checkpoints OrdaX e verificação final.
- `missions/catalog-batch.template.json`: contrato da missão.
- `requirements.txt`: Pillow 13.0.0 com suporte WebP.

Na interface, preencha origem, saída, studio e ID estável do lote. **Exportar plano de missão** gera um JSON com caminhos, ambiente, missionId e critérios. O botão não inicia processos nativos: execute o worker pelo OrdaX MCP em processo supervisionado. O ZIP component-slot contém somente os roots first-party aprovados; o worker Python/PowerShell é um companion local do repositório e não está dentro do ZIP.

O worker grava `catalog-manifest.json` e `.catalog-checkpoint.json` na saída. A origem permanece somente leitura. Para retomar, mantenha o mesmo missionId, jobId, origem, saída, studio e qualidade e marque `ORDAX_CATALOG_RESUME=true`. Arquivos com checkpoint e hash válidos são reutilizados; somente resultados ausentes ou divergentes são reprocessados.

Verifique um lote concluído:

```powershell
python.exe scripts/catalog_batch.py verify --manifest "C:\Catalogo\webp\catalog-manifest.json" --output "C:\Catalogo\webp"
```

O worker é local e fail-closed: não segue links simbólicos, rejeita saída dentro da origem e recusa checkpoint incompatível. WebP existente é validado e copiado byte a byte, sem recompressão. GIF animado fica fora da entrada estática e permanece original; imagens corrompidas são registradas como erros. Um lote com erros termina em estado partial e não é declarado concluído.

## Integração local TONART Telegram

O ponto de entrada operacional fica em `Documents/TONART-Telegram-Import/espelho-telegram/ORDAX-CATALOGO.cmd`. Ele chama o worker canônico deste app, sem copiar a implementação. A origem padrão é `%USERPROFILE%\\Downloads\\telegram-2370335738-images\\<studio>`; os WebP, manifestos e checkpoints ficam em `espelho-telegram/curadoria-local/ordax-catalog/<job-id>/`.

Use `ORDAX-CATALOGO.cmd -Studio "Nome do studio"` para um studio ou `ORDAX-CATALOGO.cmd` para todos. Depois de interrupção, retome com `ORDAX-CATALOGO.cmd -Resume`; consulte o andamento sem iniciar outra missão com `ORDAX-CATALOGO.cmd -Status`. Cada studio é um job independente com `missionId` estável e validação de hashes. Studios acima do limite canônico de 10.000 imagens são divididos em chunks determinísticos, cada um com job/checkpoint e hash da seleção; o manifesto de studio agrega os chunks. Checkpoints v1 de lotes simples continuam retomáveis. A rotina não modifica originais, não toca no SQLite de curadoria e não publica no catálogo.

## Limites atuais

- A conversão manual acontece no navegador; o worker de pasta converte e deduplica no computador. Não há upload automático.
- A origem permanece somente leitura.
- O manifesto exportado registra nome, hashes, dimensões, bytes e qualidade.
- O app não conecta diretamente a Telegram, Drive, R2, D1 ou catálogo público. Essas integrações precisam usar os ports e grants dos owners correspondentes.
- O pacote é um candidato local de componente; não representa assinatura, publicação ou instalação no OrdaX.

## Desenvolvimento e testes

Testes de domínio:

```powershell
node.exe --test --test-reporter=spec --test-concurrency=2 tests/catalog-domain.test.mjs tests/catalog-batch-plan.test.mjs
python.exe tests/test_catalog_batch.py -v
node.exe tests/browser-smoke.mjs
```

A fixture estática de montagem fica em `tests/fixture.html`; o teste interativo de Edge está em `tests/interactive-fixture.html` e é executado por `tests/browser-smoke.mjs`.
