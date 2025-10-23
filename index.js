#!/usr/bin/env node
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import AdmZip from 'adm-zip';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '../..');
const INDEX_FILE = path.join(__dirname, 'class-index.json');
const CONFIG_FILE = path.join(__dirname, 'config.json');

class JavaClassAnalyzer {
  constructor() {
    this.classIndex = new Map();
    this.config = this.loadConfig();
    this.loadIndex();
  }

  loadConfig() {
    // 1. 尝试从环境变量读取配置（mcp.json的env）
    const envConfig = this.loadEnvConfig();
    
    // 2. 尝试从本地配置文件读取
    let fileConfig = {};
    try {
      if (fs.existsSync(CONFIG_FILE)) {
        fileConfig = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
        console.error('已加载本地配置文件');
      }
    } catch (error) {
      console.error('加载配置文件失败:', error.message);
    }
    
    // 3. 默认配置
    const userHome = process.env.HOME || process.env.USERPROFILE;
    const defaultConfig = {
      maven: {
        repository: path.join(userHome, '.m2', 'repository')
      },
      groupIdMappings: [
        { groupId: 'com/ql', prefix: 'com.ql.' },
        { groupId: 'com/qinglusaas', prefix: 'com.qinglusaas.' },
        { groupId: 'io/quarkus', prefix: 'io.quarkus.' },
        { groupId: 'io/quarkiverse', prefix: 'io.quarkiverse.' },
        { groupId: 'org/apache/commons', prefix: 'org.apache.commons.' },
        { groupId: 'org/springframework', prefix: 'org.springframework.' }
      ],
      cfr: {
        jarPath: path.join(__dirname, 'cfr.jar'),
        enabled: true
      },
      decompile: {
        enableSourcesJar: true,
        enableCFR: true,
        enableJavap: true
      }
    };
    
    // 4. 合并配置（优先级：env > file > default）
    const config = this.mergeConfig(defaultConfig, fileConfig, envConfig);
    
    // 5. 处理路径变量
    if (config.maven && config.maven.repository) {
      config.maven.repository = config.maven.repository.replace('${HOME}', userHome);
    }
    if (config.cfr && config.cfr.jarPath) {
      if (!path.isAbsolute(config.cfr.jarPath)) {
        config.cfr.jarPath = path.join(__dirname, config.cfr.jarPath);
      }
    }
    
    return config;
  }

  loadEnvConfig() {
    const config = {};
    
    // Maven仓库路径
    if (process.env.MAVEN_REPO) {
      config.maven = { repository: process.env.MAVEN_REPO };
    }
    
    // CFR路径
    if (process.env.CFR_JAR_PATH) {
      config.cfr = { jarPath: process.env.CFR_JAR_PATH };
    }
    
    // GroupId映射（JSON格式）
    if (process.env.GROUP_ID_MAPPINGS) {
      try {
        config.groupIdMappings = JSON.parse(process.env.GROUP_ID_MAPPINGS);
      } catch (error) {
        console.error('解析GROUP_ID_MAPPINGS失败:', error.message);
      }
    }
    
    return config;
  }

  mergeConfig(defaultConfig, fileConfig, envConfig) {
    return {
      maven: {
        ...defaultConfig.maven,
        ...fileConfig.maven,
        ...envConfig.maven
      },
      groupIdMappings: envConfig.groupIdMappings || 
                       fileConfig.groupIdMappings || 
                       defaultConfig.groupIdMappings,
      cfr: {
        ...defaultConfig.cfr,
        ...fileConfig.cfr,
        ...envConfig.cfr
      },
      decompile: {
        ...defaultConfig.decompile,
        ...fileConfig.decompile
      }
    };
  }

  loadIndex() {
    if (fs.existsSync(INDEX_FILE)) {
      try {
        const data = JSON.parse(fs.readFileSync(INDEX_FILE, 'utf8'));
        this.classIndex = new Map(Object.entries(data));
        console.error(`已加载 ${this.classIndex.size} 个类的索引`);
      } catch (error) {
        console.error('加载索引失败:', error.message);
      }
    }
  }

  saveIndex() {
    const data = Object.fromEntries(this.classIndex);
    fs.writeFileSync(INDEX_FILE, JSON.stringify(data, null, 2));
    console.error(`已保存 ${this.classIndex.size} 个类的索引`);
  }

  async buildIndex() {
    console.error('开始构建类索引...');
    try {
      const jarFiles = this.findJarFiles();
      console.error(`找到 ${jarFiles.length} 个JAR包`);

      let totalClasses = 0;
      for (const jarPath of jarFiles) {
        try {
          const classes = this.extractClassesFromJar(jarPath);
          totalClasses += classes.length;
          for (const className of classes) {
            this.classIndex.set(className, jarPath);
          }
        } catch (error) {
          console.error(`处理JAR包失败 ${jarPath}:`, error.message);
        }
      }

      this.saveIndex();
      return {
        success: true,
        message: `索引构建完成! 共扫描 ${jarFiles.length} 个JAR包, ${totalClasses} 个类`
      };
    } catch (error) {
      return {
        success: false,
        message: `构建索引失败: ${error.message}`
      };
    }
  }

  findJarFiles() {
    const jarFiles = [];
    const userHome = process.env.HOME || process.env.USERPROFILE;
    const m2Repo = path.join(userHome, '.m2', 'repository');
    
    const targetDirs = [
      path.join(PROJECT_ROOT, 'client', 'target'),
      path.join(PROJECT_ROOT, 'domain', 'target'),
      path.join(PROJECT_ROOT, 'infra', 'target'),
      path.join(PROJECT_ROOT, 'web', 'target')
    ];

    const findJars = (dir, depth = 0) => {
      if (depth > 10 || !fs.existsSync(dir)) return;
      try {
        const files = fs.readdirSync(dir);
        for (const file of files) {
          const fullPath = path.join(dir, file);
          const stat = fs.statSync(fullPath);
          if (stat.isDirectory()) {
            findJars(fullPath, depth + 1);
          } else if (file.endsWith('.jar') && !file.endsWith('-sources.jar') && !file.endsWith('-javadoc.jar')) {
            jarFiles.push(fullPath);
          }
        }
      } catch (error) {}
    };

    const commonPrefixes = ['com/qinglusaas', 'com/ql', 'org/apache', 'io/quarkus'];
    for (const prefix of commonPrefixes) {
      const dir = path.join(m2Repo, prefix.replace(/\//g, path.sep));
      findJars(dir);
    }

    for (const targetDir of targetDirs) {
      findJars(targetDir);
    }

    return [...new Set(jarFiles)];
  }

  extractClassesFromJar(jarPath) {
    try {
      const zip = new AdmZip(jarPath);
      const zipEntries = zip.getEntries();
      return zipEntries
        .filter(entry => entry.entryName.endsWith('.class') && !entry.entryName.includes('$'))
        .map(entry => entry.entryName.replace(/\//g, '.').replace(/\.class$/, ''));
    } catch (error) {
      return [];
    }
  }

  async decompileClass(className) {
    console.error(`正在分析类: ${className}`);
    const jarPath = this.classIndex.get(className);
    if (!jarPath) {
      return {
        success: false,
        message: `未找到类 ${className},请先运行索引构建工具`
      };
    }

    console.error(`找到JAR包: ${jarPath}`);

    // 1. 优先尝试从sources.jar获取原始源码（包含JavaDoc）
    if (this.config.decompile.enableSourcesJar) {
      const sourcesJarPath = this.findSourcesJar(jarPath);
      if (sourcesJarPath && fs.existsSync(sourcesJarPath)) {
      console.error(`找到源码包: ${sourcesJarPath}`);
      try {
        const sourceCode = this.extractSourceFromJar(className, sourcesJarPath);
        if (sourceCode) {
          return {
            success: true,
            className: className,
            jarPath: jarPath,
            sourceCode: sourceCode,
            note: '来自源码包(包含完整JavaDoc注释)'
          };
        }
      } catch (error) {
        console.error('读取源码包失败:', error.message);
      }
    }
    }

    // 2. 使用CFR反编译（无JavaDoc）
    if (this.config.decompile.enableCFR && 
        this.config.cfr.enabled && 
        fs.existsSync(this.config.cfr.jarPath)) {
      try {
        const classPath = className.replace(/\./g, '/') + '.class';
        const output = execSync(
          `java -jar "${this.config.cfr.jarPath}" --extraclasspath "${jarPath}" "${classPath}"`,
          {
            cwd: path.dirname(jarPath),
            encoding: 'utf8',
            maxBuffer: 5 * 1024 * 1024
          }
        );
        return {
          success: true,
          className: className,
          jarPath: jarPath,
          sourceCode: output,
          note: 'CFR反编译(不含JavaDoc注释)'
        };
      } catch (error) {}
    }

    // 3. 降级到javap
    if (this.config.decompile.enableJavap) {
      return this.javapDecompile(className, jarPath);
    }
    
    // 4. 返回基本信息
    return {
      success: true,
      className: className,
      jarPath: jarPath,
      sourceCode: `类名: ${className}\nJAR包: ${jarPath}\n\n所有反编译策略已禁用`,
      note: '基本信息'
    };
  }

  findSourcesJar(jarPath) {
    // 1. 先尝试同目录下的sources.jar
    const localSourcesJar = jarPath.replace(/\.jar$/, '-sources.jar');
    if (fs.existsSync(localSourcesJar)) {
      return localSourcesJar;
    }

    // 2. 尝试从Maven仓库查找
    // 从JAR路径提取artifact信息
    // 例如: d:\...\target\...\com.ql.qinglu-model-1.0.22.jar
    const jarName = path.basename(jarPath);
    const match = jarName.match(/^(.+?)-([\d.]+(?:-(?:SNAPSHOT|RELEASE|hello))?)\.jar$/);
    
    if (match) {
      let fullArtifactId = match[1]; // 可能包含groupId前缀，如 com.ql.qinglu-model
      const version = match[2];
      
      // 从配置读取Maven仓库路径和groupId映射
      const m2Repo = this.config.maven.repository;
      const groupIdMappings = this.config.groupIdMappings;
      
      for (const { groupId, prefix } of groupIdMappings) {
        // 如果artifactId包含groupId前缀，需要去除
        let artifactId = fullArtifactId;
        if (fullArtifactId.startsWith(prefix)) {
          artifactId = fullArtifactId.substring(prefix.length);
        }
        
        const mavenSourcesJar = path.join(
          m2Repo,
          groupId,
          artifactId,
          version,
          `${artifactId}-${version}-sources.jar`
        );
        
        if (fs.existsSync(mavenSourcesJar)) {
          console.error(`在Maven仓库找到源码包: ${mavenSourcesJar}`);
          return mavenSourcesJar;
        }
      }
      
      // 如果上面都没找到，直接尝试使用完整artifactId（可能没有groupId前缀）
      for (const { groupId } of groupIdMappings) {
        const mavenSourcesJar = path.join(
          m2Repo,
          groupId,
          fullArtifactId,
          version,
          `${fullArtifactId}-${version}-sources.jar`
        );
        
        if (fs.existsSync(mavenSourcesJar)) {
          console.error(`在Maven仓库找到源码包: ${mavenSourcesJar}`);
          return mavenSourcesJar;
        }
      }
    }
    
    return null;
  }

  extractSourceFromJar(className, sourcesJarPath) {
    try {
      const zip = new AdmZip(sourcesJarPath);
      const sourcePath = className.replace(/\./g, '/') + '.java';
      const sourceEntry = zip.getEntry(sourcePath);
      
      if (sourceEntry) {
        return sourceEntry.getData().toString('utf8');
      }
      return null;
    } catch (error) {
      console.error('提取源码失败:', error.message);
      return null;
    }
  }

  javapDecompile(className, jarPath) {
    try {
      const zip = new AdmZip(jarPath);
      const classPath = className.replace(/\./g, '/') + '.class';
      const classEntry = zip.getEntry(classPath);
      
      if (!classEntry) {
        return {
          success: false,
          message: `在JAR包中未找到类文件: ${classPath}`
        };
      }

      try {
        const tempDir = path.join(__dirname, 'temp');
        if (!fs.existsSync(tempDir)) {
          fs.mkdirSync(tempDir, { recursive: true });
        }
        
        const tempClassFile = path.join(tempDir, path.basename(classPath));
        fs.writeFileSync(tempClassFile, classEntry.getData());
        
        const output = execSync(`javap -c -private "${tempClassFile}"`, { encoding: 'utf8' });
        fs.unlinkSync(tempClassFile);
        
        return {
          success: true,
          className: className,
          jarPath: jarPath,
          sourceCode: output,
          note: 'javap字节码(不含JavaDoc注释)'
        };
      } catch (error) {
        return {
          success: true,
          className: className,
          jarPath: jarPath,
          sourceCode: `类名: ${className}\nJAR包: ${jarPath}\n\n提示: 安装CFR反编译器获取更好效果\n下载: https://github.com/leibnitz27/cfr/releases/latest`,
          note: '基本信息'
        };
      }
    } catch (error) {
      return {
        success: false,
        message: `反编译失败: ${error.message}`
      };
    }
  }

  searchClasses(keyword) {
    const results = [];
    const lowerKeyword = keyword.toLowerCase();
    for (const [className, jarPath] of this.classIndex.entries()) {
      if (className.toLowerCase().includes(lowerKeyword)) {
        results.push({ className, jarPath });
      }
    }
    return results.slice(0, 50);
  }
}

const server = new Server({
  name: 'java-class-analyzer',
  version: '1.0.0',
}, {
  capabilities: { tools: {} }
});

const analyzer = new JavaClassAnalyzer();

server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: 'java_class_indexer',
        description: '构建Java项目依赖类的索引。扫描Maven依赖的所有JAR包,建立类名到JAR包的映射关系。',
        inputSchema: {
          type: 'object',
          properties: {},
          required: []
        }
      },
      {
        name: 'java_class_analyzer',
        description: '分析和反编译指定的Java类。根据类的全限定名查找对应的JAR包并进行反编译,返回源代码。',
        inputSchema: {
          type: 'object',
          properties: {
            className: {
              type: 'string',
              description: '要分析的类的全限定名,例如: com.qinglusaas.connect.domain.model.BizPushRecordDTO'
            }
          },
          required: ['className']
        }
      },
      {
        name: 'java_class_search',
        description: '搜索Java类。根据关键词模糊搜索已索引的类名,返回匹配的类列表。',
        inputSchema: {
          type: 'object',
          properties: {
            keyword: {
              type: 'string',
              description: '搜索关键词'
            }
          },
          required: ['keyword']
        }
      }
    ]
  };
});

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    switch (name) {
      case 'java_class_indexer': {
        const result = await analyzer.buildIndex();
        return {
          content: [{ type: 'text', text: JSON.stringify(result, null, 2) }]
        };
      }

      case 'java_class_analyzer': {
        const { className } = args;
        if (!className) {
          throw new Error('缺少必需参数: className');
        }
        
        const result = await analyzer.decompileClass(className);
        
        if (result.success) {
          return {
            content: [{
              type: 'text',
              text: `# 类分析结果\n\n**类名:** ${result.className}\n**JAR包:** ${result.jarPath}\n${result.note ? `**说明:** ${result.note}\n` : ''}\n\n## 源代码\n\n\`\`\`java\n${result.sourceCode}\n\`\`\``
            }]
          };
        } else {
          return {
            content: [{ type: 'text', text: `分析失败: ${result.message}` }]
          };
        }
      }

      case 'java_class_search': {
        const { keyword } = args;
        if (!keyword) {
          throw new Error('缺少必需参数: keyword');
        }
        
        const results = analyzer.searchClasses(keyword);
        
        if (results.length === 0) {
          return {
            content: [{ type: 'text', text: `未找到匹配 "${keyword}" 的类` }]
          };
        }
        
        const resultText = results.map((r, i) => 
          `${i + 1}. ${r.className}\n   JAR: ${r.jarPath}`
        ).join('\n\n');
        
        return {
          content: [{
            type: 'text',
            text: `# 搜索结果 (共 ${results.length} 个)\n\n${resultText}`
          }]
        };
      }

      default:
        throw new Error(`未知工具: ${name}`);
    }
  } catch (error) {
    return {
      content: [{ type: 'text', text: `错误: ${error.message}` }],
      isError: true
    };
  }
});

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('Java Class Analyzer MCP Server 已启动');
}

main().catch((error) => {
  console.error('启动失败:', error);
  process.exit(1);
});

