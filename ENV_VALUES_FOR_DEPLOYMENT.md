# SkillSwap deployment environment variables
Use [docs/DEPLOYMENT_GUIDE.md](docs/DEPLOYMENT_GUIDE.md) and [render.yaml](render.yaml). All database names are selected explicitly in backend code. Do not commit MongoDB credentials or auth, webhook or internal secrets. Never deploy with DEV_BYPASS_AUTH enabled. Public link status is tracked in [DEPLOYMENT_LINKS.md](DEPLOYMENT_LINKS.md).
