# README templates

Read this when writing a new README, adding logo cells, building a featured
table, or drafting LinkedIn copy.

## Logo cells

Compact Markdown table cell:

```html
<a href="PROJECT_URL"><img src="LOGO_URL" alt="Project logo" height="18"></a> <a href="PROJECT_URL">Project</a>
```

No-wrap HTML table cell when logo and text split across lines:

```html
<td nowrap="nowrap" width="180"><a href="PROJECT_URL"><img src="LOGO_URL" alt="Project logo" height="18"></a>&nbsp;<a href="PROJECT_URL">project-name</a></td>
```

## Intro

```markdown
# Open Source Contributions

I have been contributing to open source for more than a decade. Every
contribution is a chance to learn something new and collaborate with amazing
communities.

Name's GitHub handle: [username](https://github.com/username)
```

## Main matrix

```markdown
## Contribution Matrix

| Project | PRs Created | Open PRs | Merged PRs |
|---------|-------------|----------|------------|
| <a href="https://github.com/apache/hadoop"><img src="LOGO" alt="Apache Hadoop logo" height="18"></a> <a href="https://github.com/apache/hadoop">Apache Hadoop</a> | [13](https://github.com/apache/hadoop/pulls/username) | 10 | 3 |
| **Total PRs** | **13** | **10** | **3** |
```

## Featured contributions

Preferred columns:

| Column | Use |
| --- | --- |
| Project | Logo plus linked project name |
| Ecosystem | Parent ecosystem, community listing, marketplace, docs, or announcement |
| Role | Creator, maintainer, contributor, architect, reviewer |
| Problem Solved | One concrete problem the project or contribution addressed |
| Tech Stack | Short comma-separated list |
| Metrics | Stars, forks, downloads, adoption, merged status, or other public metrics |

Use an HTML table for this section when it has many columns:

```html
<table>
  <thead>
    <tr>
      <th>Project</th>
      <th>Ecosystem</th>
      <th>Role</th>
      <th>Problem Solved</th>
      <th>Tech Stack</th>
      <th>Metrics</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td nowrap="nowrap" width="180"><a href="PROJECT_URL"><img src="LOGO_URL" alt="Project logo" height="18"></a>&nbsp;<a href="PROJECT_URL">project-name</a></td>
      <td><a href="ECOSYSTEM_URL"><img src="ECOSYSTEM_LOGO" alt="Ecosystem logo" height="18"></a>&nbsp;<a href="ECOSYSTEM_URL">Ecosystem</a></td>
      <td>Creator, architect, maintainer</td>
      <td>NVIDIA GPU observability through <code>nvidia-smi</code> / NVML metrics shipped into Elasticsearch.</td>
      <td>Go, Elastic Beats, Elasticsearch, NVIDIA SMI/NVML, Python</td>
      <td>56 stars, 18 forks</td>
    </tr>
  </tbody>
</table>
```

## LinkedIn copy

Write short, warm prose. Mention current focus areas only when relevant:

```text
I have been contributing to open source for more than a decade. Every
contribution is a chance to learn something new and collaborate with amazing
communities.

Lately, my focus has been around the AI ecosystem, including OpenClaw, NemoClaw,
Inspect AI, Inspect Petri, Hermes Agent, and PyTorch.

#OpenSource #AI #MachineLearning #PyTorch #InspectAI #OpenClaw
```
