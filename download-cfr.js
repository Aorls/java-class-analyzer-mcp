#!/usr/bin/env node

/**
 * 自动下载CFR反编译器
 */

import https from 'https';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const CFR_VERSION = '0.152';
const CFR_URL = `https://github.com/leibnitz27/cfr/releases/download/${CFR_VERSION}/cfr-${CFR_VERSION}.jar`;
const CFR_PATH = path.join(__dirname, 'cfr.jar');

console.log('========================================');
console.log('  CFR反编译器自动下载');
console.log('========================================\n');

// 检查是否已存在
if (fs.existsSync(CFR_PATH)) {
  console.log('✅ CFR已存在，跳过下载');
  console.log(`   ${CFR_PATH}\n`);
  process.exit(0);
}

console.log(`正在下载 CFR ${CFR_VERSION}...`);
console.log(`URL: ${CFR_URL}\n`);

// 下载文件
const file = fs.createWriteStream(CFR_PATH);
let downloadedSize = 0;

https.get(CFR_URL, {
  headers: {
    'User-Agent': 'Mozilla/5.0'
  }
}, (response) => {
  // 处理重定向
  if (response.statusCode === 301 || response.statusCode === 302) {
    console.log('跟随重定向...');
    https.get(response.headers.location, (redirectResponse) => {
      const totalSize = parseInt(redirectResponse.headers['content-length'], 10);
      console.log(`文件大小: ${(totalSize / 1024 / 1024).toFixed(2)} MB\n`);
      
      redirectResponse.on('data', (chunk) => {
        downloadedSize += chunk.length;
        const percent = ((downloadedSize / totalSize) * 100).toFixed(1);
        process.stdout.write(`\r下载进度: ${percent}% (${(downloadedSize / 1024 / 1024).toFixed(2)} MB / ${(totalSize / 1024 / 1024).toFixed(2)} MB)`);
      });
      
      redirectResponse.pipe(file);
      
      file.on('finish', () => {
        file.close();
        console.log('\n\n✅ CFR下载成功!');
        console.log(`   保存位置: ${CFR_PATH}`);
        console.log(`   文件大小: ${(fs.statSync(CFR_PATH).size / 1024 / 1024).toFixed(2)} MB\n`);
      });
    }).on('error', handleError);
  } else if (response.statusCode === 200) {
    const totalSize = parseInt(response.headers['content-length'], 10);
    console.log(`文件大小: ${(totalSize / 1024 / 1024).toFixed(2)} MB\n`);
    
    response.on('data', (chunk) => {
      downloadedSize += chunk.length;
      const percent = ((downloadedSize / totalSize) * 100).toFixed(1);
      process.stdout.write(`\r下载进度: ${percent}% (${(downloadedSize / 1024 / 1024).toFixed(2)} MB / ${(totalSize / 1024 / 1024).toFixed(2)} MB)`);
    });
    
    response.pipe(file);
    
    file.on('finish', () => {
      file.close();
      console.log('\n\n✅ CFR下载成功!');
      console.log(`   保存位置: ${CFR_PATH}`);
      console.log(`   文件大小: ${(fs.statSync(CFR_PATH).size / 1024 / 1024).toFixed(2)} MB\n`);
    });
  } else {
    handleError(new Error(`HTTP ${response.statusCode}: ${response.statusMessage}`));
  }
}).on('error', handleError);

file.on('error', (err) => {
  fs.unlink(CFR_PATH, () => {});
  handleError(err);
});

function handleError(err) {
  console.error('\n\n❌ 下载失败:', err.message);
  console.error('\n可选方案:');
  console.error('1. 手动下载: https://github.com/leibnitz27/cfr/releases/latest');
  console.error(`2. 保存到: ${CFR_PATH}`);
  console.error('3. 或使用javap作为降级方案（无需CFR）\n');
  
  // 清理失败的文件
  if (fs.existsSync(CFR_PATH)) {
    fs.unlinkSync(CFR_PATH);
  }
  
  // 不要终止进程，允许安装继续
  process.exit(0);
}


