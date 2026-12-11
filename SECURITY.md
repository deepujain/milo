## Security

NVIDIA is dedicated to the security and trust of its software products and services, including all source code repositories managed through our organization.

If you need to report a security issue, use the appropriate contact points outlined below.
**DO NOT report security vulnerabilities through public GitHub issues or pull requests.**

## How to Report a Vulnerability

Report a potential security vulnerability in Starfighter or any NVIDIA product through one of the following channels.

### NVIDIA Vulnerability Disclosure Program

Submit a report through the [NVIDIA Vulnerability Disclosure Program](https://www.nvidia.com/en-us/security/report-vulnerability/).
This is the preferred method for reporting security concerns across all NVIDIA products.

### Email

Send an encrypted email to [psirt@nvidia.com](mailto:psirt@nvidia.com).
Use the [NVIDIA public PGP key](https://www.nvidia.com/en-us/security/pgp-key) to encrypt the message.

### GitHub Private Vulnerability Reporting

Use [GitHub's private vulnerability reporting](https://docs.github.com/en/code-security/how-tos/report-and-fix-vulnerabilities/configure-vulnerability-reporting/configuring-private-vulnerability-reporting-for-a-repository) on this repository.
Open the **Security** tab and select **Report a vulnerability**.

## What to Include

- Product name and version or commit that contains the vulnerability.
- Type of vulnerability (code execution, credential exposure, privilege escalation, and so on).
- Step-by-step instructions to reproduce it.
- Proof-of-concept or exploit code.
- Potential impact, including how an attacker could exploit it.

## What to Expect

NVIDIA's Product Security Incident Response Team (PSIRT) triages all incoming reports:

1. NVIDIA acknowledges receipt and begins analysis.
2. NVIDIA validates the report and determines severity.
3. NVIDIA develops and tests corrective actions.
4. NVIDIA publishes a security bulletin and releases a fix.

See the [PSIRT Policies](https://www.nvidia.com/en-us/security/) page for timelines and acknowledgement practices.

## Scope

Starfighter runs coding agents on your machine with your GitHub and agent sign-ins. Reports about how it handles
those credentials, the local server on `localhost:4317`, agent sandboxes, the testing-key proxy, and what it
publishes to GitHub are in scope. Vulnerabilities in the coding agents themselves belong to their vendors.
