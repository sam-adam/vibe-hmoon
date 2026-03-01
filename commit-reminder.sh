#!/bin/bash

# Git commit reminder script
echo "🔄 Git Commit Reminder 🔄"
echo "=========================="
echo ""
echo "Current git status:"
git status --porcelain
echo ""
echo "Recent commits:"
git log --oneline -5
echo ""
echo "To commit changes, run:"
echo "git add ."
echo "git commit -m \"feat: description of changes\""
echo "git push"
echo ""
echo "Remember to commit periodically!"
